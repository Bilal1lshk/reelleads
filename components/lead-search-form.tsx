"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Loader2,
  Plus,
  X,
  XCircle,
} from "lucide-react";
import {
  createSavedSearch,
  getHealthStatus,
  getOverview,
  getWorkspaceBusinessProfile,
  saveLeadsToCrm,
  searchLeads,
  type SearchResponse,
} from "@/lib/api";
import {
  DEFAULT_BUSINESS_PROFILE,
  FEATURE_AUTOPILOT,
  FEATURE_REVIEW_BEFORE_SAVE,
  getClientProfile,
} from "@/lib/config";
import { EUROPE_COUNTRIES, SELECTABLE_COUNTRIES } from "@/lib/countries";
import { useLeadsStore } from "@/lib/store";
import { cn, LEAD_TYPE_LABELS, PLATFORM_LABELS } from "@/lib/utils";
import type {
  CompanySizeTier,
  Lead,
  LeadPlatform,
  LeadType,
  LinkedInSearchProgress,
} from "@/types/lead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionChip } from "@/components/ui/option-chip";
import {
  MultiSelectPopover,
  type RegionPresetOption,
} from "@/components/ui/multi-select-popover";
import { TagList } from "@/components/ui/tag-list";
import { TagInput } from "@/components/ui/tag-input";
import { PresetCards, type PresetCardOption } from "@/components/ui/preset-cards";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ScoreBadge } from "@/components/score-badge";
import { SearchSummary } from "@/components/search-summary";
import { useToast } from "@/components/providers";

const LAST_SEARCH_KEY = "nicheleads:last-search";
const SAVED_PRESET_KEY = "nicheleads:search-preset";

const NICHE_SUGGESTIONS = [
  "Fashion",
  "Food",
  "Real estate",
  "Fitness",
  "Beauty",
  "Coaching",
  "E-commerce",
  "Talking head",
  "Faceless videos",
  "Podcasts",
  "Tech",
  "SaaS",
  "Animation software",
  "Video production",
  "Motion design",
  "Explainer videos",
];

const JOB_TITLE_SUGGESTIONS = [
  "Founder",
  "Co-Founder",
  "CEO",
  "Owner",
  "Head of Marketing",
  "Head of Growth",
  "Product Marketing Manager",
  "CTO",
];

const CLIENT_TYPE_OPTIONS: {
  value: LeadType;
  label: string;
  description: string;
}[] = [
  {
    value: "local_brand",
    label: "Local brands",
    description: "Shops and businesses with Instagram or Google listings",
  },
  {
    value: "creator",
    label: "Instagram creators",
    description: "Creators posting reels and brand content",
  },
  {
    value: "coach",
    label: "Coaches",
    description: "Consultants, trainers, and course creators",
  },
  {
    value: "youtuber",
    label: "YouTubers",
    description: "Channels publishing regular long-form or Shorts",
  },
  {
    value: "agency",
    label: "Agencies",
    description: "Marketing, creative, and production agencies",
  },
];

const PLATFORM_OPTIONS: {
  value: LeadPlatform;
  label: string;
}[] = [
  { value: "exa", label: "AI Agents" },
  { value: "linkedin", label: "LinkedIn (Tavily)" },
  { value: "x", label: "X / Twitter (Tavily)" },
  { value: "youtube", label: "YouTube" },
  { value: "instagram", label: "Instagram" },
  { value: "tavily", label: "Browser Search" },
];

type SourcePresetMode =
  | "recommended"
  | "local_business"
  | "hiring"
  | "saas_founders"
  | "custom";

const SOURCE_PRESET_OPTIONS: PresetCardOption<SourcePresetMode>[] = [
  {
    value: "recommended",
    title: "Recommended",
    description: "Runs all ready sources automatically.",
  },
  {
    value: "saas_founders",
    title: "SaaS founders",
    description: "LinkedIn + X + AI Agents + YouTube + Browser Search.",
  },
  {
    value: "local_business",
    title: "Local businesses",
    description: "Browser search for high-potential local businesses.",
  },
  {
    value: "hiring",
    title: "Hiring posts only",
    description: "LinkedIn + AI Agents + Browser Search.",
  },
  {
    value: "custom",
    title: "Custom",
    description: "Pick individual sources.",
  },
];

const LOCAL_BUSINESS_PLATFORMS: LeadPlatform[] = ["tavily"];
const HIRING_PLATFORMS: LeadPlatform[] = ["linkedin", "exa", "tavily"];
const SAAS_FOUNDER_PLATFORMS: LeadPlatform[] = [
  "linkedin",
  "x",
  "exa",
  "youtube",
  "tavily",
];

const LEAD_COUNT_OPTIONS: { value: 10 | 25 | 50 | 100; label: string }[] = [
  { value: 10, label: "10" },
  { value: 25, label: "25" },
  { value: 50, label: "50" },
  { value: 100, label: "100" },
];

const GULF_MIDDLE_EAST = [
  "Lebanon",
  "United Arab Emirates",
  "Saudi Arabia",
  "Qatar",
  "Kuwait",
  "Bahrain",
  "Oman",
  "Egypt",
  "Turkey",
];

const COUNTRY_REGIONS: RegionPresetOption[] = [
  { label: "Europe", items: EUROPE_COUNTRIES },
  { label: "North America", items: ["United States", "Canada"] },
  { label: "Middle East", items: GULF_MIDDLE_EAST },
  { label: "Asia", items: ["India", "Pakistan", "Bangladesh"] },
];

interface SavedSearchState {
  niches: string[];
  clientTypes: LeadType[];
  sourceMode: SourcePresetMode;
  customPlatforms: LeadPlatform[];
  countries: string[];
  excludedCountries: string[];
  city: string;
  targetJobTitles?: string[];
  targetCities?: string[];
  keywords?: string;
  excludeKeywords?: string;
  companySize?: CompanySizeTier | "all";
  minScore?: number;
  searchDepth?: "basic" | "advanced";
  maxQueries?: number;
  count: 10 | 25 | 50 | 100;
}

const SAAS_VIDEO_PRESET: SavedSearchState = {
  niches: ["SaaS", "B2B SaaS", "AI SaaS", "Developer tools SaaS"],
  clientTypes: ["local_brand", "agency", "creator", "coach", "youtuber"],
  sourceMode: "saas_founders",
  customPlatforms: ["linkedin", "x", "exa", "youtube", "tavily"],
  countries: [],
  excludedCountries: [],
  city: "",
  targetJobTitles: [
    "Founder",
    "Co-Founder",
    "CEO",
    "Head of Marketing",
    "Product Marketing Manager",
  ],
  targetCities: [],
  keywords:
    "SaaS, software platform, product demo, explainer video, animation, motion design, product launch, developer tools",
  excludeKeywords:
    "video agency, video production agency, freelance video editor, video editing service, motion design agency, enterprise, fortune 500",
  companySize: "all",
  minScore: 70,
  count: 50,
};

type SourceProgressState = "waiting" | "searching" | "done" | "warning";

interface SourceProgressRow {
  platform: LeadPlatform;
  label: string;
  state: SourceProgressState;
  count?: number;
  message?: string;
}

function estimateSeconds(sourceCount: number, leadCount: number): string {
  const base = leadCount <= 10 ? 15 : leadCount <= 25 ? 25 : leadCount <= 50 ? 45 : 75;
  const adjusted = Math.max(10, Math.round(base * Math.max(0.6, Math.min(1.2, sourceCount / 4))));
  return `About ${adjusted} seconds`;
}

function StepHeading({
  step,
  title,
  hint,
  action,
}: {
  step?: number;
  title: string;
  hint: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex min-w-0 items-start gap-2.5">
        {step ? (
          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-foreground text-[10.5px] font-semibold tabular-nums text-background">
            {step}
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="text-[13.5px] font-semibold tracking-[-0.01em] text-foreground">
            {title}
          </h2>
          <p className="mt-0.5 text-[12px] leading-4 text-muted-foreground">
            {hint}
          </p>
        </div>
      </div>
      {action}
    </div>
  );
}

export function LeadSearchForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const {
    workspaceId,
    resetFilters,
    openReviewModal,
    notifyNewSearchResults,
  } = useLeadsStore();

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: getHealthStatus,
    staleTime: 60_000,
  });

  const { data: authMeData } = useQuery<{
    user: { isDemo?: boolean; leadLimit?: number | null } | null;
  }>({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return { user: null };
      return res.json();
    },
    staleTime: 60_000,
    retry: false,
  });

  const { data: overviewData } = useQuery({
    queryKey: ["overview", workspaceId],
    queryFn: () => getOverview(workspaceId),
    staleTime: 30_000,
  });

  const isDemoUser = Boolean(authMeData?.user?.isDemo);
  const demoLeadLimit = authMeData?.user?.leadLimit ?? 100;
  const currentLeadCount = overviewData?.stats?.total ?? 0;
  const demoRemaining = isDemoUser
    ? Math.max(0, demoLeadLimit - currentLeadCount)
    : null;

  const businessProfileQuery = useQuery({
    queryKey: ["business-profile", workspaceId],
    queryFn: getWorkspaceBusinessProfile,
  });
  const { data: businessProfileData } = businessProfileQuery;

  const profile = React.useMemo(
    () => getClientProfile(workspaceId),
    [workspaceId]
  );

  const [niches, setNiches] = React.useState<string[]>([]);
  const [clientTypes, setClientTypes] = React.useState<LeadType[]>([]);
  const [sourceMode, setSourceMode] =
    React.useState<SourcePresetMode>("recommended");
  const [customPlatforms, setCustomPlatforms] = React.useState<LeadPlatform[]>([
    "exa",
    "linkedin",
    "youtube",
    "instagram",
    "tavily",
  ]);
  const [countries, setCountries] = React.useState<string[]>([]);
  const [prevCountriesUndo, setPrevCountriesUndo] = React.useState<
    string[] | null
  >(null);
  const [excludedCountries, setExcludedCountries] = React.useState<string[]>(
    profile.excludedCountries
  );
  const [showExcludes, setShowExcludes] = React.useState(false);
  const [city, setCity] = React.useState<string>("");
  const [targetJobTitles, setTargetJobTitles] = React.useState<string[]>([]);
  const [targetCities, setTargetCities] = React.useState<string[]>([]);
  const [keywords, setKeywords] = React.useState<string>("");
  const [excludeKeywords, setExcludeKeywords] = React.useState<string>("");
  const [companySize, setCompanySize] = React.useState<CompanySizeTier | "all">("all");
  const [minScore, setMinScore] = React.useState<number>(0);
  const [count, setCount] = React.useState<10 | 25 | 50 | 100>(50);
  const [searchDepth, setSearchDepth] =
    React.useState<"basic" | "advanced">("advanced");
  const [maxQueries, setMaxQueries] = React.useState(12);

  const [countriesOpen, setCountriesOpen] = React.useState(false);
  const [excludedOpen, setExcludedOpen] = React.useState(false);

  const [saveSearchOpen, setSaveSearchOpen] = React.useState(false);
  const [saveName, setSaveName] = React.useState("");
  const [saveSchedule, setSaveSchedule] = React.useState<
    "off" | "daily" | "weekly"
  >("daily");
  const [saveHour, setSaveHour] = React.useState("7");
  const [saveMinScore, setSaveMinScore] = React.useState("75");
  const [saveDigestEmail, setSaveDigestEmail] = React.useState("");
  const [savingSearch, setSavingSearch] = React.useState(false);

  const [lastSavedSearch, setLastSavedSearch] =
    React.useState<SavedSearchState | null>(null);
  const savedPresetAvailableRef = React.useRef(false);
  const profileDefaultsAppliedRef = React.useRef(false);
  const profileLoadErrorNotifiedRef = React.useRef(false);
  const [searchPreferencesLoaded, setSearchPreferencesLoaded] =
    React.useState(false);

  const [isSearching, setIsSearching] = React.useState(false);
  const [progressRows, setProgressRows] = React.useState<SourceProgressRow[]>([]);
  const [lastResult, setLastResult] = React.useState<SearchResponse | null>(
    null
  );
  const [resultsModalOpen, setResultsModalOpen] = React.useState(false);
  const [previewLeads, setPreviewLeads] = React.useState<Lead[]>([]);
  const [addedIds, setAddedIds] = React.useState<Set<string>>(new Set());
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [savingAll, setSavingAll] = React.useState(false);
  const [searchError, setSearchError] = React.useState<string | null>(null);
  const [linkedinProgress, setLinkedInProgress] =
    React.useState<LinkedInSearchProgress | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(LAST_SEARCH_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedSearchState;
        if (Array.isArray(parsed.niches)) setLastSavedSearch(parsed);
      }
      const workspaceKey = `${SAVED_PRESET_KEY}:${workspaceId || "default"}`;
      const presetRaw =
        localStorage.getItem(workspaceKey) || localStorage.getItem(SAVED_PRESET_KEY);
      if (presetRaw) {
        const preset = JSON.parse(presetRaw) as SavedSearchState;
        if (Array.isArray(preset.niches) && preset.niches.length > 0) {
          savedPresetAvailableRef.current = true;
          setNiches(preset.niches);
          if (Array.isArray(preset.clientTypes)) setClientTypes(preset.clientTypes);
          if (preset.sourceMode) setSourceMode(preset.sourceMode);
          if (Array.isArray(preset.customPlatforms))
            setCustomPlatforms(preset.customPlatforms);
          if (Array.isArray(preset.countries)) setCountries(preset.countries);
          if (Array.isArray(preset.excludedCountries))
            setExcludedCountries(preset.excludedCountries);
          if (typeof preset.city === "string") setCity(preset.city);
          if (Array.isArray(preset.targetJobTitles))
            setTargetJobTitles(preset.targetJobTitles);
          if (Array.isArray(preset.targetCities))
            setTargetCities(preset.targetCities);
          if (typeof preset.keywords === "string") setKeywords(preset.keywords);
          if (typeof preset.excludeKeywords === "string")
            setExcludeKeywords(preset.excludeKeywords);
          if (preset.companySize) setCompanySize(preset.companySize);
          if (typeof preset.minScore === "number") setMinScore(preset.minScore);
          if (preset.searchDepth) setSearchDepth(preset.searchDepth);
          if (typeof preset.maxQueries === "number")
            setMaxQueries(preset.maxQueries);
          if (preset.count) setCount(preset.count);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setSearchPreferencesLoaded(true);
    }
  }, [workspaceId]);

  React.useEffect(() => {
    const businessProfile =
      businessProfileData?.profile ||
      (businessProfileQuery.isError ? DEFAULT_BUSINESS_PROFILE : undefined);
    if (
      !searchPreferencesLoaded ||
      !businessProfile ||
      profileDefaultsAppliedRef.current
    ) {
      return;
    }

    profileDefaultsAppliedRef.current = true;
    if (!savedPresetAvailableRef.current) {
      setNiches(businessProfile.niches);
      setClientTypes(businessProfile.clientTypes);
      setTargetJobTitles(["Founder", "CEO", "Head of Marketing"]);
    }
  }, [
    businessProfileData,
    businessProfileQuery.isError,
    searchPreferencesLoaded,
  ]);

  React.useEffect(() => {
    if (
      !businessProfileQuery.isError ||
      profileLoadErrorNotifiedRef.current
    ) {
      return;
    }
    profileLoadErrorNotifiedRef.current = true;
    notify("Could not load saved business details. Using default lead filters.", "error");
  }, [businessProfileQuery.isError, notify]);

  const isSourceConfigured = React.useCallback(
    (platform: LeadPlatform): boolean => {
      if (!health?.connectors) return true;
      const val = health.connectors[platform];
      return val === undefined ? true : Boolean(val);
    },
    [health]
  );

  const readyPlatforms = React.useMemo(
    () =>
      PLATFORM_OPTIONS.filter((p) => isSourceConfigured(p.value)).map(
        (p) => p.value
      ),
    [isSourceConfigured]
  );

  const unavailablePlatforms = React.useMemo(
    () => PLATFORM_OPTIONS.filter((p) => !isSourceConfigured(p.value)),
    [isSourceConfigured]
  );

  const activePlatforms = React.useMemo<LeadPlatform[]>(() => {
    if (sourceMode === "recommended") {
      return readyPlatforms;
    }
    if (sourceMode === "local_business") {
      return LOCAL_BUSINESS_PLATFORMS.filter((p) => isSourceConfigured(p));
    }
    if (sourceMode === "hiring") {
      return HIRING_PLATFORMS.filter((p) => isSourceConfigured(p));
    }
    if (sourceMode === "saas_founders") {
      return SAAS_FOUNDER_PLATFORMS.filter((p) => isSourceConfigured(p));
    }
    return customPlatforms.filter((p) => isSourceConfigured(p));
  }, [customPlatforms, isSourceConfigured, readyPlatforms, sourceMode]);

  const activePlatformLabels = React.useMemo(
    () =>
      activePlatforms
        .map(
          (p) => PLATFORM_OPTIONS.find((opt) => opt.value === p)?.label || p
        )
        .join(", "),
    [activePlatforms]
  );

  const applyCountryPreset = (next: string[]) => {
    setPrevCountriesUndo(countries);
    const excludedSet = new Set(excludedCountries.map((c) => c.toLowerCase()));
    setCountries(next.filter((c) => !excludedSet.has(c.toLowerCase())));
  };

  const handleUndoCountries = () => {
    if (prevCountriesUndo !== null) {
      setCountries(prevCountriesUndo);
      setPrevCountriesUndo(null);
    }
  };

  const scrollToStep = (stepId: string) => {
    const el = document.getElementById(stepId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const presetStorageKey = `${SAVED_PRESET_KEY}:${workspaceId || "default"}`;

  const buildCurrentState = (): SavedSearchState => ({
    niches,
    clientTypes,
    sourceMode,
    customPlatforms,
    countries,
    excludedCountries,
    city,
    targetJobTitles,
    targetCities,
    keywords,
    excludeKeywords,
    companySize,
    minScore,
    searchDepth,
    maxQueries,
    count,
  });

  const applySavedState = (s: SavedSearchState) => {
    setNiches(s.niches);
    setClientTypes(s.clientTypes);
    setSourceMode(s.sourceMode);
    setCustomPlatforms(s.customPlatforms);
    setCountries(s.countries);
    setExcludedCountries(s.excludedCountries);
    setCity(s.city);
    setTargetJobTitles(s.targetJobTitles ?? []);
    setTargetCities(s.targetCities ?? []);
    setKeywords(s.keywords ?? "");
    setExcludeKeywords(s.excludeKeywords ?? "");
    setCompanySize(s.companySize ?? "all");
    setMinScore(typeof s.minScore === "number" ? s.minScore : 0);
    setSearchDepth(s.searchDepth ?? "advanced");
    setMaxQueries(s.maxQueries ?? 12);
    setCount(s.count);
    setPrevCountriesUndo(null);
  };

  const handleReset = () => {
    setNiches([]);
    setClientTypes([]);
    setSourceMode("recommended");
    setCustomPlatforms(["exa", "linkedin", "youtube", "instagram", "tavily"]);
    setCountries([]);
    setExcludedCountries([]);
    setCity("");
    setTargetJobTitles([]);
    setTargetCities([]);
    setKeywords("");
    setExcludeKeywords("");
    setCompanySize("all");
    setMinScore(0);
    setSearchDepth("advanced");
    setMaxQueries(12);
    setCount(50);
    setPrevCountriesUndo(null);
    setLastResult(null);
    setSearchError(null);
    notify("Search form reset");
  };

  const handleSaveAsPreset = () => {
    try {
      const snapshot = buildCurrentState();
      localStorage.setItem(presetStorageKey, JSON.stringify(snapshot));
      notify("Saved as default preset for this workspace");
    } catch {
      notify("Could not save preset", "error");
    }
  };

  const applySaasVideoPreset = () => {
    applySavedState(SAAS_VIDEO_PRESET);
    notify("SaaS founders preset applied — you can edit any filter");
  };

  const disabledReason = React.useMemo(() => {
    if (niches.length === 0) return "Add at least one niche";
    if (clientTypes.length === 0) return "Select at least one client type";
    // Empty countries = Worldwide (allowed).
    if (activePlatforms.length === 0) return "Select at least one source";
    return null;
  }, [activePlatforms.length, clientTypes.length, niches.length]);

  const runSearch = async (override?: Partial<SavedSearchState>) => {
    const useNiches = override?.niches ?? niches;
    const useClientTypes = override?.clientTypes ?? clientTypes;
    const useCountries = override?.countries ?? countries;
    const useExcluded = override?.excludedCountries ?? excludedCountries;
    const useCity = override?.city ?? city;
    const useCount = override?.count ?? count;

    if (
      useNiches.length === 0 ||
      useClientTypes.length === 0 ||
      activePlatforms.length === 0
    ) {
      return;
    }

    const snapshot: SavedSearchState = {
      niches: useNiches,
      clientTypes: useClientTypes,
      sourceMode,
      customPlatforms,
      countries: useCountries,
      excludedCountries: useExcluded,
      city: useCity,
      targetJobTitles,
      targetCities,
      keywords,
      excludeKeywords,
      companySize,
      minScore,
      searchDepth,
      maxQueries,
      count: useCount,
    };

    try {
      localStorage.setItem(LAST_SEARCH_KEY, JSON.stringify(snapshot));
      setLastSavedSearch(snapshot);
    } catch {
      // ignore storage error
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsSearching(true);
    setLastResult(null);
    setSearchError(null);
    setLinkedInProgress(null);

    const initialRows: SourceProgressRow[] = [
      ...activePlatforms.map((p, idx) => ({
        platform: p,
        label: PLATFORM_OPTIONS.find((opt) => opt.value === p)?.label || p,
        state: (idx === 0 ? "searching" : "waiting") as SourceProgressState,
      })),
      ...unavailablePlatforms.map((p) => ({
        platform: p.value,
        label: p.label,
        state: "warning" as SourceProgressState,
        message: "skipped, key missing",
      })),
    ];
    setProgressRows(initialRows);

    const timer = window.setInterval(() => {
      setProgressRows((prev) => {
        const nextWaitingIdx = prev.findIndex((r) => r.state === "waiting");
        if (nextWaitingIdx === -1) return prev;
        return prev.map((r, i) =>
          i === nextWaitingIdx ? { ...r, state: "searching" } : r
        );
      });
    }, 900);

    try {
      const res = await searchLeads(
        {
          workspaceId,
          offer: businessProfileData?.profile.offer || profile.offer,
          niche: useNiches.join(", "),
          keywords: keywords.trim() || undefined,
          excludeKeywords: excludeKeywords.trim() || undefined,
          companySize,
          minScore: minScore > 0 ? minScore : undefined,
          clientTypes: useClientTypes,
          platforms: activePlatforms,
          country: useCountries[0] || "all",
          countries: useCountries,
          excludedCountries: useExcluded,
          city: useCity.trim(),
          targetJobTitles,
          targetCities,
          searchDepth,
          maxQueries,
          requireSaaSMatch:
            sourceMode === "saas_founders" ||
            useNiches.some((niche) => /\bsaas\b/i.test(niche)),
          count: useCount,
          saveToCrm: true,
        },
        controller.signal,
        activePlatforms.includes("linkedin")
          ? (progress) => {
              setLinkedInProgress(progress);
              if (progress.leads?.length) {
                setPreviewLeads((current) => {
                  const byId = new Map(current.map((lead) => [lead.id, lead]));
                  for (const lead of progress.leads || []) {
                    byId.set(lead.id, lead);
                  }
                  return [...byId.values()].slice(0, useCount);
                });
              }
            }
          : undefined
      );

      window.clearInterval(timer);

      const statsMap = new Map(
        (res.sourceStats ?? []).map((s) => [s.platform, s])
      );

      setProgressRows((prev) =>
        prev.map((row) => {
          if (row.state === "warning") return row;
          const stat = statsMap.get(row.platform);
          if (stat?.warning) {
            return {
              ...row,
              state: "warning",
              message: stat.warning,
            };
          }
          return {
            ...row,
            state: "done",
            count: stat?.kept ?? 0,
          };
        })
      );

      setLastResult(res);
      setPreviewLeads(res.leads);
      setAddedIds(new Set());
      if (FEATURE_REVIEW_BEFORE_SAVE && res.reviewRequired) {
        queryClient.invalidateQueries({ queryKey: ["pending-leads"] });
        if (res.leads.length > 0) {
          const runId = res.searchRunId || "";
          notifyNewSearchResults(runId);
          notify(`${res.leads.length} leads fetched — ready to review`, "success", {
            label: "Show leads",
            onClick: () => openReviewModal(runId || null),
          });
          try {
            if (
              localStorage.getItem("nicheleads:browser-notify") === "true" &&
              typeof Notification !== "undefined" &&
              Notification.permission === "granted"
            ) {
              new Notification("NicheLeads", {
                body: `${res.leads.length} leads fetched. Review before saving.`,
              });
            }
          } catch {
            // ignore notification errors
          }
        } else {
          notify("No new leads fetched for this search");
        }
      } else {
        resetFilters();
        queryClient.invalidateQueries({ queryKey: ["leads"] });
        queryClient.invalidateQueries({ queryKey: ["overview"] });
        if (res.leads.length > 0) {
          notify(`${res.leads.length} leads fetched`, "success", {
            label: "Show leads",
            onClick: () => router.push("/leads"),
          });
        } else {
          notify("No new leads fetched for this search");
        }
      }
    } catch (err) {
      window.clearInterval(timer);
      if ((err as Error)?.name === "AbortError") {
        setSearchError("Search cancelled.");
        setProgressRows([]);
      } else {
        setSearchError(
          err instanceof Error ? err.message : "Search failed. Please retry."
        );
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setLinkedInProgress((current) =>
      current ? { ...current, status: "cancelled" } : current
    );
  };

  const handleBroadenSearch = () => {
    const broadenedNiches = niches.slice(0, 2);
    setNiches(broadenedNiches);
    setCountries([]);
    setCity("");
    runSearch({
      niches: broadenedNiches,
      countries: [],
      city: "",
    });
  };

  const handleAddOne = async (lead: Lead) => {
    setSavingId(lead.id);
    try {
      await saveLeadsToCrm([lead], workspaceId);
      setAddedIds((prev) => new Set(prev).add(lead.id));
      resetFilters();
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      notify(`Added "${lead.name}" to Leads CRM`);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Failed to add lead to Leads CRM",
        "error"
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleSkipOne = (id: string) => {
    setPreviewLeads((prev) => prev.filter((l) => l.id !== id));
  };

  const handleAddAll = async () => {
    const remaining = previewLeads.filter((l) => !addedIds.has(l.id));
    if (remaining.length === 0) return;

    setSavingAll(true);
    try {
      const res = await saveLeadsToCrm(remaining, workspaceId);
      setAddedIds((prev) => {
        const next = new Set(prev);
        for (const l of remaining) next.add(l.id);
        return next;
      });
      resetFilters();
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      const limitNote =
        res.skippedLimitCount && res.skippedLimitCount > 0
          ? `, ${res.skippedLimitCount} skipped (${res.leadLimit ?? 100}-lead demo limit)`
          : "";
      notify(
        `Added ${res.insertedCount} leads to Leads CRM (${res.updatedCount} updated${limitNote})`
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "Failed to save leads to Leads CRM",
        "error"
      );
    } finally {
      setSavingAll(false);
    }
  };

  const unaddedCount = previewLeads.filter((l) => !addedIds.has(l.id)).length;

  const summaryRows = React.useMemo(
    () => [
      {
        label: "Niches",
        value: niches.length > 0 ? niches.join(", ") : "None selected",
        stepId: "step-niches",
      },
      {
        label: "Client types",
        value:
          clientTypes.length > 0
            ? clientTypes.map((t) => LEAD_TYPE_LABELS[t]).join(", ")
            : "None selected",
        stepId: "step-client-types",
      },
      {
        label: "Countries",
        value:
          countries.length === 0
            ? `All countries${
                excludedCountries.length > 0
                  ? ` (excluding ${excludedCountries.length})`
                  : ""
              }`
            : `${countries.length} ${
                countries.length === 1 ? "country" : "countries"
              }${
                excludedCountries.length > 0
                  ? ` (excluding ${excludedCountries.length})`
                  : ""
              }${city.trim() ? ` · ${city.trim()}` : ""}`,
        stepId: "step-where",
      },
      {
        label: "Sources",
        value: activePlatformLabels || "None selected",
        stepId: "step-sources",
      },
      {
        label: "Leads",
        value: `${count} leads`,
        stepId: "step-count",
      },
    ],
    [
      activePlatformLabels,
      city,
      clientTypes,
      count,
      countries.length,
      excludedCountries.length,
      niches,
    ]
  );

  const estimatedTime = React.useMemo(
    () => estimateSeconds(activePlatforms.length, count),
    [activePlatforms.length, count]
  );

  return (
    <div className="space-y-6">
      {lastSavedSearch && !isSearching && !lastResult && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-[12px] shadow-card">
          <span className="text-muted-foreground ">
            Last search: {lastSavedSearch.niches.slice(0, 3).join(", ")}
            {lastSavedSearch.niches.length > 3 ? "…" : ""} ·{" "}
            {lastSavedSearch.count} leads
          </span>
          <button
            type="button"
            onClick={() => applySavedState(lastSavedSearch)}
            className="min-h-[44px] sm:min-h-0 font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded px-1  cursor-pointer"
          >
            Use last search
          </button>
        </div>
      )}

      {/* Progress / Result panel */}
      {(isSearching || progressRows.length > 0 || lastResult || searchError) && (
        <section
          aria-live="polite"
          className="max-w-[720px] space-y-4 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5"
        >
          {isSearching && (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-medium text-foreground ">
                <Loader2 className="h-4 w-4 animate-spin text-brand" aria-hidden="true" />
                <span>
                  {activePlatforms.includes("linkedin")
                    ? "Searching LinkedIn profiles..."
                    : "Searching sources..."}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCancel}
                className="min-h-[44px] sm:min-h-[32px]"
              >
                Cancel
              </Button>
            </div>
          )}

          {searchError && (
            <p className="text-sm text-red-600 ">
              {searchError}
            </p>
          )}

          {linkedinProgress && (
            <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-foreground">
                  LinkedIn search: {linkedinProgress.status}
                </span>
                <span className="text-muted-foreground">
                  {linkedinProgress.queriesCompleted}/{linkedinProgress.totalQueries} queries ·{" "}
                  {linkedinProgress.queryUsage} Tavily requests
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="LinkedIn query progress"
                aria-valuemin={0}
                aria-valuemax={linkedinProgress.totalQueries || 1}
                aria-valuenow={linkedinProgress.queriesCompleted}
                className="h-1.5 overflow-hidden rounded-full bg-border"
              >
                <div
                  className="h-full rounded-full bg-brand transition-[width] duration-200"
                  style={{
                    width: `${
                      linkedinProgress.totalQueries
                        ? Math.min(
                            100,
                            (linkedinProgress.queriesCompleted /
                              linkedinProgress.totalQueries) *
                              100
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                <span>{linkedinProgress.leadsDiscovered} profiles discovered</span>
                <span>{linkedinProgress.duplicateLeadsRemoved} duplicate profiles</span>
                <span>{linkedinProgress.qualifiedLeads} qualified</span>
              </div>
              {linkedinProgress.currentQuery && (
                <p className="truncate text-muted-foreground" title={linkedinProgress.currentQuery}>
                  Current query: {linkedinProgress.currentQuery}
                </p>
              )}
              {linkedinProgress.message && (
                <p className="text-muted-foreground">{linkedinProgress.message}</p>
              )}
            </div>
          )}

          {progressRows.length > 0 && (
            <ul className="divide-y divide-border/60 text-xs ">
              {progressRows.map((row) => (
                <li
                  key={row.platform}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <span className="font-medium text-foreground ">
                    {row.label}
                  </span>
                  <span className="flex items-center gap-1.5 text-muted-foreground ">
                    {row.state === "waiting" && (
                      <>
                        <Clock className="h-3.5 w-3.5 text-muted-foreground/60" aria-hidden="true" />
                        <span>waiting</span>
                      </>
                    )}
                    {row.state === "searching" && (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" aria-hidden="true" />
                        <span>searching</span>
                      </>
                    )}
                    {row.state === "done" && (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-green-600" aria-hidden="true" />
                        <span className="text-foreground ">
                          {row.count ?? 0} found
                        </span>
                      </>
                    )}
                    {row.state === "warning" && (
                      <>
                        <XCircle className="h-3.5 w-3.5 text-muted-foreground/60" aria-hidden="true" />
                        <span>{row.message || "skipped"}</span>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {lastResult && !isSearching && (
            <div className="space-y-3 border-t border-border pt-3 ">
              {lastResult.leads.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-foreground ">
                    No leads found. Try more countries or fewer niches.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleBroadenSearch}
                    className="min-h-[44px] sm:min-h-[32px]"
                  >
                    Broaden search
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-medium text-foreground ">
                    {FEATURE_REVIEW_BEFORE_SAVE && lastResult.reviewRequired
                      ? `Found ${lastResult.pendingCount ?? previewLeads.length} leads ready for review`
                      : `Added ${lastResult.insertedCount} new leads, ${lastResult.updatedCount} duplicates skipped`}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {FEATURE_REVIEW_BEFORE_SAVE && lastResult.reviewRequired ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          openReviewModal(lastResult.searchRunId || null)
                        }
                        className="min-h-[44px] sm:min-h-[32px]"
                      >
                        Review leads
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => router.push("/leads")}
                        className="min-h-[44px] sm:min-h-[32px]"
                      >
                        Show all leads
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setLastResult(null);
                        setPreviewLeads([]);
                        setProgressRows([]);
                      }}
                      className="min-h-[44px] sm:min-h-[32px]"
                    >
                      New search
                    </Button>
                  </div>
                </div>
              )}

              {previewLeads.length > 0 && (
                <div className="divide-y divide-border/60 rounded-xl border border-border bg-muted/40   ">
                  {previewLeads.slice(0, 10).map((lead) => (
                    <div
                      key={lead.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-foreground ">
                          {lead.name}
                        </p>
                        <p className="truncate text-muted-foreground ">
                          {[
                            lead.sourcePlatform
                              ? PLATFORM_LABELS[lead.sourcePlatform] || lead.sourcePlatform
                              : null,
                            lead.city || lead.country !== "Unknown" ? lead.city || lead.country : null,
                            lead.email || lead.whatsapp || lead.instagram || lead.website,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded border border-border bg-card px-1.5 py-0.5 font-medium tabular-nums text-foreground   ">
                          {lead.score}
                        </span>
                        {lead.sourceUrl && (
                          <a
                            href={lead.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-brand hover:underline "
                          >
                            Open
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                  {previewLeads.length > 10 && (
                    <div className="px-3 py-2 text-xs text-muted-foreground ">
                      +{previewLeads.length - 10} more leads fetched
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Main layout: 720px steps column + 320px sticky summary */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch();
          }}
          noValidate
          className="min-w-0 flex-1 max-w-[720px] space-y-4"
        >
          <section className="rounded-xl border border-brand/25 bg-brand-soft/35 p-4 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-brand">
                  Niche preset
                </p>
                <h2 className="mt-1 text-[14px] font-semibold tracking-[-0.01em] text-foreground">
                  SaaS founders & developers
                </h2>
                <p className="mt-1 max-w-2xl text-[12px] leading-5 text-muted-foreground">
                  Targets founders at SaaS and software companies. Results must
                  show software evidence and meet the minimum lead score.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={applySaasVideoPreset}
                disabled={isSearching}
              >
                Apply preset
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5 text-[10.5px] text-muted-foreground">
              <span className="rounded-md border border-border bg-card px-1.5 py-0.5">1–50 people</span>
              <span className="rounded-md border border-border bg-card px-1.5 py-0.5">Pre-seed / Seed / Series A</span>
              <span className="rounded-md border border-border bg-card px-1.5 py-0.5">USA, UK, CA, AU, UAE</span>
              <span className="rounded-md border border-border bg-card px-1.5 py-0.5">Min score 60</span>
            </div>
          </section>

          {/* Step 1: What do you do? */}
          <section
            id="step-niches"
            className="scroll-mt-16 space-y-3.5 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5  "
          >
            <StepHeading
              step={1}
              title="What do you do?"
              hint="Add up to 8 niches or content styles you edit for."
            />

            <TagInput
              id="search-niche"
              values={niches}
              onChange={setNiches}
              suggestions={NICHE_SUGGESTIONS}
              maxTags={8}
              disabled={isSearching}
              ariaLabel="Niches"
            />
            <div className="space-y-1.5 border-t border-border pt-3">
              <label className="block text-xs font-medium text-muted-foreground">
                LinkedIn job titles
              </label>
              <TagInput
                id="search-job-titles"
                values={targetJobTitles}
                onChange={setTargetJobTitles}
                suggestions={JOB_TITLE_SUGGESTIONS}
                maxTags={20}
                placeholder="Add titles such as Founder or CEO"
                disabled={isSearching}
                ariaLabel="LinkedIn job titles"
              />
              <p className="text-[11px] text-muted-foreground">
                Used by LinkedIn search. Leave empty to search common decision-maker titles.
              </p>
            </div>
          </section>

          {/* Step 2: Who do you want as clients? */}
          <section
            id="step-client-types"
            className="scroll-mt-16 space-y-3.5 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5  "
          >
            <StepHeading
              step={2}
              title="Who do you want as clients?"
              hint="Choose the buyer profiles to target."
              action={
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    disabled={isSearching}
                    onClick={() =>
                      setClientTypes(CLIENT_TYPE_OPTIONS.map((o) => o.value))
                    }
                    className="rounded font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 px-1 cursor-pointer"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    disabled={isSearching}
                    onClick={() => setClientTypes([])}
                    className="rounded font-medium text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 px-1 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              }
            />

            <div
              role="group"
              aria-label="Client types"
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {CLIENT_TYPE_OPTIONS.map((opt) => {
                const selected = clientTypes.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    disabled={isSearching}
                    onClick={() =>
                      setClientTypes((prev) =>
                        prev.includes(opt.value)
                          ? prev.filter((x) => x !== opt.value)
                          : [...prev, opt.value]
                      )
                    }
                    className={cn(
                      "flex min-h-[44px] flex-col items-start rounded-xl border p-3 text-left transition-colors",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                      selected
                        ? "border-brand bg-brand-soft/60  "
                        : "border-border bg-card hover:border-input hover:bg-muted/40   ",
                      isSearching ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                    )}
                  >
                    <span className="text-sm font-medium text-foreground ">
                      {opt.label}
                    </span>
                    <span className="mt-0.5 text-xs text-muted-foreground ">
                      {opt.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 3: Where? */}
          <section
            id="step-where"
            className="scroll-mt-16 space-y-4 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5  "
          >
            <StepHeading
              step={3}
              title="Where are they?"
              hint="Pick target countries or leave empty to search worldwide."
            />

            {/* Quick presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {
                  label: "Europe & USA",
                  items: profile.countries,
                },
                {
                  label: "Gulf & Middle East",
                  items: GULF_MIDDLE_EAST,
                },
                {
                  label: "USA only",
                  items: ["United States"],
                },
                {
                  label: "Worldwide",
                  items: [],
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isSearching}
                  onClick={() => applyCountryPreset(preset.items)}
                  className="inline-flex min-h-[44px] sm:min-h-[28px] items-center rounded-md border border-border bg-muted/50 px-2.5 text-xs font-medium text-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40     cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
              {prevCountriesUndo !== null && (
                <button
                  type="button"
                  onClick={handleUndoCountries}
                  className="min-h-[44px] sm:min-h-[28px] px-2 text-xs font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded  cursor-pointer"
                >
                  Undo
                </button>
              )}
            </div>

            <div className="space-y-2">
              <MultiSelectPopover
                id="search-countries"
                items={SELECTABLE_COUNTRIES}
                selected={countries}
                onChange={(next) => {
                  setPrevCountriesUndo(null);
                  setCountries(next);
                }}
                placeholder="All countries"
                itemNoun="selected"
                regions={COUNTRY_REGIONS}
                blockedItems={excludedCountries}
                blockedMessage="This country is in your exclude list."
                open={countriesOpen}
                onOpenChange={setCountriesOpen}
                disabled={isSearching}
                ariaLabel="Countries"
              />

              <p className="text-xs text-muted-foreground ">
                {countries.length === 0
                  ? "All countries selected"
                  : `${countries.length} ${
                      countries.length === 1 ? "country" : "countries"
                    } selected`}
              </p>

              <TagList
                items={countries}
                maxVisible={6}
                onRemove={(country) =>
                  setCountries((prev) => prev.filter((c) => c !== country))
                }
                onOverflowClick={() => setCountriesOpen(true)}
                disabled={isSearching}
              />
            </div>

            {/* Collapsible Exclude countries */}
            <div className="border-t border-border pt-3 ">
              <button
                type="button"
                aria-expanded={showExcludes}
                onClick={() => setShowExcludes((v) => !v)}
                className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded px-1   cursor-pointer"
              >
                {showExcludes ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Exclude countries ({excludedCountries.length})</span>
              </button>

              {showExcludes && (
                <div className="mt-2.5 space-y-2">
                  <MultiSelectPopover
                    id="search-exclude-countries"
                    items={SELECTABLE_COUNTRIES}
                    selected={excludedCountries}
                    onChange={setExcludedCountries}
                    placeholder="None excluded"
                    itemNoun="excluded"
                    regions={COUNTRY_REGIONS}
                    blockedItems={countries}
                    blockedMessage="This country is already in your target list."
                    open={excludedOpen}
                    onOpenChange={setExcludedOpen}
                    disabled={isSearching}
                    ariaLabel="Exclude countries"
                  />
                  <TagList
                    items={excludedCountries}
                    maxVisible={6}
                    variant="exclude"
                    onRemove={(country) =>
                      setExcludedCountries((prev) =>
                        prev.filter((c) => c !== country)
                      )
                    }
                    onOverflowClick={() => setExcludedOpen(true)}
                    disabled={isSearching}
                  />
                </div>
              )}
            </div>

            {/* City */}
            <div className="space-y-1.5 border-t border-border pt-3 ">
              <label
                htmlFor="search-target-cities"
                className="block text-xs font-medium text-muted-foreground"
              >
                LinkedIn target cities
              </label>
              <TagInput
                id="search-target-cities"
                values={targetCities}
                onChange={setTargetCities}
                maxTags={20}
                placeholder="Add cities such as Austin or London"
                disabled={isSearching}
                ariaLabel="LinkedIn target cities"
              />
              <p className="text-[11px] text-muted-foreground">
                Search expands across each city and country. Leave blank to use selected countries.
              </p>
            </div>

            <div className="space-y-1.5 border-t border-border pt-3 ">
              <label
                htmlFor="search-city"
                className="block text-xs font-medium text-muted-foreground "
              >
                City
              </label>
              <Input
                id="search-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. London, Dubai, New York"
                disabled={isSearching}
                className="h-9 rounded-xl border-border text-sm focus-visible:ring-ring/40"
              />
              <p className="text-xs text-muted-foreground ">
                Optional filter used by other sources.
              </p>
            </div>
          </section>

          {/* Sources */}
          <section
            id="step-sources"
            className="scroll-mt-16 space-y-3.5 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5  "
          >
            <StepHeading
              step={4}
              title="Which sources should we scan?"
              hint="Choose a preset or pick sources manually."
            />

            <PresetCards
              options={SOURCE_PRESET_OPTIONS}
              value={sourceMode}
              onChange={setSourceMode}
              disabled={isSearching}
              ariaLabel="Source presets"
            />

            {sourceMode === "custom" && (
              <div
                role="group"
                aria-label="Custom sources"
                className="flex flex-wrap gap-2 pt-1"
              >
                {PLATFORM_OPTIONS.map((opt) => {
                  const configured = isSourceConfigured(opt.value);
                  return (
                    <OptionChip
                      key={opt.value}
                      label={opt.label}
                      selected={configured && customPlatforms.includes(opt.value)}
                      disabled={isSearching || !configured}
                      onToggle={() => {
                        if (!configured) return;
                        setCustomPlatforms((prev) =>
                          prev.includes(opt.value)
                            ? prev.filter((x) => x !== opt.value)
                            : [...prev, opt.value]
                        );
                      }}
                    />
                  );
                })}
              </div>
            )}

            <p className="text-xs text-muted-foreground ">
              Searching: {activePlatformLabels || "No sources selected"}
            </p>

            {unavailablePlatforms.length > 0 && (
              <p className="text-xs text-muted-foreground ">
                {unavailablePlatforms
                  .map((p) => `${p.label} is off: API key missing`)
                  .join(" · ")}{" "}
                <Link
                  href="/settings"
                  className="font-medium text-brand hover:underline "
                >
                  Fix in Settings
                </Link>
              </p>
            )}
          </section>

          {/* Step 4: How many leads? */}
          <section
            id="step-count"
            className="scroll-mt-16 space-y-3.5 rounded-xl border border-border bg-card p-4 shadow-card sm:p-5  "
          >
            <StepHeading
              step={5}
              title="How many leads?"
              hint="More leads take longer. 50 usually takes 30 to 60 seconds."
            />

            <SegmentedControl
              ariaLabel="Number of leads"
              options={LEAD_COUNT_OPTIONS}
              value={count}
              onChange={(val) => setCount(val)}
              disabled={isSearching}
            />

            {isDemoUser && (
              <p
                className={cn(
                  "text-xs",
                  demoRemaining === 0
                    ? "font-medium text-amber-700 dark:text-amber-300"
                    : "text-muted-foreground"
                )}
              >
                {demoRemaining === 0
                  ? `Demo limit reached (${currentLeadCount} / ${demoLeadLimit} leads). Delete existing leads in Leads CRM to search for more.`
                  : `Demo workspace quota: ${currentLeadCount} / ${demoLeadLimit} leads used (${demoRemaining} remaining).`}
              </p>
            )}

            <div className="grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="search-keywords"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Keywords
                </label>
                <TagInput
                  id="search-keywords"
                  values={keywords
                    .split(/[,\n;]+/)
                    .map((keyword) => keyword.trim())
                    .filter(Boolean)}
                  onChange={(values) => setKeywords(values.join(", "))}
                  suggestions={[
                    "Product demo",
                    "Animation",
                    "Explainer video",
                    "Motion design",
                    "Product launch",
                  ]}
                  maxTags={20}
                  placeholder="Add keywords such as animation or product demo"
                  disabled={isSearching}
                  ariaLabel="Search keywords"
                />
              </div>
              <div>
                <label
                  htmlFor="search-exclude-keywords"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Exclude keywords
                </label>
                <Input
                  id="search-exclude-keywords"
                  value={excludeKeywords}
                  onChange={(e) => setExcludeKeywords(e.target.value)}
                  placeholder="e.g. agency, freelancer, enterprise"
                  disabled={isSearching}
                  className="h-8 text-xs"
                />
              </div>
              <div>
                <label
                  htmlFor="search-size"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Company size
                </label>
                <select
                  id="search-size"
                  value={companySize}
                  onChange={(e) =>
                    setCompanySize(e.target.value as CompanySizeTier | "all")
                  }
                  disabled={isSearching}
                  className="h-8 w-full rounded-xl border border-border bg-card px-2 text-xs"
                >
                  <option value="all">Any size</option>
                  <option value="solo">1–10 people (solo)</option>
                  <option value="small">1–50 people (small)</option>
                  <option value="medium">50–250 people (medium)</option>
                  <option value="large">250+ people (large)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="search-depth"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  LinkedIn search depth
                </label>
                <select
                  id="search-depth"
                  value={searchDepth}
                  onChange={(e) =>
                    setSearchDepth(e.target.value as "basic" | "advanced")
                  }
                  disabled={isSearching}
                  className="h-8 w-full rounded-xl border border-border bg-card px-2 text-xs"
                >
                  <option value="basic">Basic</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="search-budget"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Tavily query budget
                </label>
                <select
                  id="search-budget"
                  value={maxQueries}
                  onChange={(e) => setMaxQueries(Number(e.target.value))}
                  disabled={isSearching}
                  className="h-8 w-full rounded-xl border border-border bg-card px-2 text-xs"
                >
                  {[5, 10, 12, 20, 30].map((budget) => (
                    <option key={budget} value={budget}>
                      {budget} queries
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="search-min-score"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  Minimum score (0–100)
                </label>
                <Input
                  id="search-min-score"
                  type="number"
                  min={0}
                  max={100}
                  value={minScore || ""}
                  onChange={(e) =>
                    setMinScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                  }
                  placeholder="0 (no minimum)"
                  disabled={isSearching}
                  className="h-8 text-xs"
                />
                <p className="mt-1 text-[10.5px] text-muted-foreground">
                  Use 60+ to keep only strong matches.
                </p>
              </div>
            </div>
          </section>
        </form>

        {/* Right sticky summary card + Mobile bottom bar */}
        <SearchSummary
          rows={summaryRows}
          estimatedTime={estimatedTime}
          disabledReason={disabledReason}
          isSubmitting={isSearching}
          onEditStep={scrollToStep}
          onReset={handleReset}
          onSavePreset={handleSaveAsPreset}
          onSaveSearch={
            FEATURE_AUTOPILOT
              ? () => {
                  setSaveName(niches.slice(0, 2).join(", ") || "Saved search");
                  setSaveSearchOpen(true);
                }
              : undefined
          }
          onSubmit={() => runSearch()}
        />
      </div>

      {FEATURE_AUTOPILOT && saveSearchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Save this search"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5 space-y-4  ">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground ">
                Save this search
              </h3>
              <button
                type="button"
                onClick={() => setSaveSearchOpen(false)}
                className="text-xs text-muted-foreground hover:text-foreground  cursor-pointer"
              >
                Close
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!saveName.trim()) return;
                setSavingSearch(true);
                try {
                  await createSavedSearch({
                    workspaceId,
                    name: saveName.trim(),
                    params: {
                      niche: niches.join(", "),
                      clientTypes,
                      platforms: activePlatforms,
                      country: countries[0] || "all",
                      countries,
                      excludedCountries,
                      city: city.trim(),
                      count,
                      offer: profile.offer,
                    },
                    schedule: saveSchedule,
                    runAtHour: Math.max(
                      0,
                      Math.min(23, Number(saveHour) || 7)
                    ),
                    timezone:
                      Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
                    minScore: Math.max(
                      0,
                      Math.min(100, Number(saveMinScore) || 75)
                    ),
                    maxLeadsPerRun: 25,
                    digestEmail: saveDigestEmail.trim() || undefined,
                  });
                  queryClient.invalidateQueries({
                    queryKey: ["saved-searches"],
                  });
                  queryClient.invalidateQueries({ queryKey: ["overview"] });
                  setSaveSearchOpen(false);
                  notify("Search saved to Autopilot");
                } catch (err) {
                  notify(
                    err instanceof Error
                      ? err.message
                      : "Failed to save search",
                    "error"
                  );
                } finally {
                  setSavingSearch(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block text-muted-foreground mb-1">Name</label>
                <Input
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  placeholder="e.g. Daily Fashion & Creators"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted-foreground mb-1">Schedule</label>
                  <select
                    value={saveSchedule}
                    onChange={(e) =>
                      setSaveSchedule(
                        e.target.value as "off" | "daily" | "weekly"
                      )
                    }
                    className="h-9 w-full rounded-xl border border-border bg-card px-2.5 text-sm  "
                  >
                    <option value="off">Off</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>
                <div>
                  <label className="block text-muted-foreground mb-1">
                    Run hour (0–23 UTC)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={23}
                    value={saveHour}
                    onChange={(e) => setSaveHour(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted-foreground mb-1">
                    Minimum score
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={saveMinScore}
                    onChange={(e) => setSaveMinScore(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-muted-foreground mb-1">
                    Digest email (optional)
                  </label>
                  <Input
                    type="email"
                    value={saveDigestEmail}
                    onChange={(e) => setSaveDigestEmail(e.target.value)}
                    placeholder="you@domain.com"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSaveSearchOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={savingSearch}>
                  {savingSearch ? "Saving..." : "Save search"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fetched leads popup modal (flat list, no grouping, add to Leads CRM) */}
      {resultsModalOpen && lastResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fetched leads"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-border bg-card  ">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5 ">
              <div>
                <h3 className="text-sm font-semibold text-foreground ">
                  Fetched leads ({previewLeads.length})
                </h3>
                <p className="text-xs text-muted-foreground ">
                  Select leads to add to Leads CRM.
                  {addedIds.size > 0 && ` ${addedIds.size} added so far.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {unaddedCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddAll}
                    disabled={savingAll}
                    className="min-h-[44px] sm:min-h-[32px]"
                  >
                    {savingAll ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    Add all to Leads CRM ({unaddedCount})
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setResultsModalOpen(false);
                    router.push("/leads");
                  }}
                  className="min-h-[44px] sm:min-h-[32px]"
                >
                  Open Leads CRM
                </Button>
                <button
                  type="button"
                  aria-label="Close fetched leads"
                  onClick={() => setResultsModalOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground   cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="hover-thin-scrollbar flex-1 overflow-y-auto divide-y divide-gray-200 ">
              {previewLeads.length === 0 ? (
                <p className="p-6 text-center text-xs text-muted-foreground ">
                  No leads remaining in this list.
                </p>
              ) : (
                previewLeads.map((lead) => {
                  const isAdded = addedIds.has(lead.id);
                  const isSaving = savingId === lead.id;

                  return (
                    <div
                      key={lead.id}
                      className={cn(
                        "flex flex-wrap items-start justify-between gap-3 px-5 py-3.5 text-xs transition-colors",
                        isAdded && "bg-green-50/40 dark:bg-green-950/10"
                      )}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground ">
                            {lead.name}
                          </span>
                          <ScoreBadge score={lead.score} />
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground  ">
                            {lead.sourcePlatform
                              ? PLATFORM_LABELS[lead.sourcePlatform] ||
                                lead.sourcePlatform
                              : "Web"}
                          </span>
                          <span className="text-[11px] text-muted-foreground ">
                            {LEAD_TYPE_LABELS[lead.type] || lead.type} ·{" "}
                            {[lead.city, lead.country]
                              .filter((v) => v && v !== "Unknown")
                              .join(", ") || "Global"}
                          </span>
                        </div>

                        {lead.whyThisLead && (
                          <p className="text-muted-foreground ">
                            {lead.whyThisLead}
                          </p>
                        )}

                        {lead.sourceSnippet && (
                          <p className="line-clamp-2 text-[11px] text-muted-foreground ">
                            {lead.sourceSnippet}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-muted-foreground ">
                          {lead.email && <span>Email: {lead.email}</span>}
                          {lead.whatsapp && (
                            <span>WhatsApp: {lead.whatsapp}</span>
                          )}
                          {lead.instagram && <span>IG: {lead.instagram}</span>}
                          {lead.sourceUrl && (
                            <a
                              href={lead.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-brand hover:underline "
                            >
                              View source
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {isAdded ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled
                            className="border-green-300 text-green-700 dark:border-green-800 dark:text-green-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Added
                          </Button>
                        ) : (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleAddOne(lead)}
                              disabled={isSaving || savingAll}
                              className="min-h-[44px] sm:min-h-[32px]"
                            >
                              {isSaving ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" />
                              )}
                              Add to Leads CRM
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => handleSkipOne(lead.id)}
                              disabled={isSaving || savingAll}
                              aria-label={`Skip ${lead.name}`}
                              className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-0"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
