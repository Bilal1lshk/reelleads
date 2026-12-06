export type LeadType =
  | "local_brand"
  | "creator"
  | "coach"
  | "youtuber"
  | "agency";

export type LeadStatus =
  | "new"
  | "contacted"
  | "replied"
  | "meeting_booked"
  | "sample_sent"
  | "call_booked"
  | "won"
  | "lost"
  | "not_fit";

export type LeadPlatform =
  | "youtube"
  | "reddit"
  | "facebook"
  | "instagram"
  | "tiktok"
  | "x"
  | "linkedin"
  | "ytjobs"
  | "contra"
  | "upwork"
  | "behance"
  | "google_places"
  | "google_cse"
  | "exa"
  | "tavily"
  | "csv_import"
  | "manual";

export type LeadNoteEntry = {
  id: string;
  text: string;
  createdAt: string;
};

export type LeadActivityEntry = {
  id: string;
  type: "status_change" | "field_edit" | "note_added" | "contact_logged" | "message_regenerated" | "created";
  actor?: string;
  field?: string;
  from?: string;
  to?: string;
  detail?: string;
  at: string;
};

export interface LeadHookContext {
  sourceType:
    | "hiring_post"
    | "youtube"
    | "instagram"
    | "linkedin"
    | "web"
    | "generic";
  basedOn: string;
  requirements?: string[];
  latestTitle?: string;
  capturedAt: string;
}

export interface LeadMessages {
  shortDm?: string;
  email?: { subject: string; body: string };
  loomScript?: string;
  followUp?: string;
  generatedAt: string;
  tone?: string;
}

export type CompanySizeTier = "solo" | "small" | "medium" | "large";

export interface EmailVerificationResult {
  syntaxValid: boolean;
  mxValid: boolean | null;
  isRoleAddress: boolean;
  isDisposable: boolean;
  status: "verified" | "risky" | "invalid" | "unverified";
  checkedAt: string;
}

export type Lead = {
  id: string;
  name: string;
  type: LeadType;
  city: string;
  country: string;
  /** true = country came from the source data itself; false = unknown/unverified */
  countryVerified?: boolean;
  score: number;
  whyThisLead: string;
  matchReasons?: string[];
  instagram?: string;
  whatsapp?: string;
  email?: string;
  emailVerification?: EmailVerificationResult;
  website?: string;
  domain?: string;
  normalizedName?: string;
  companySize?: CompanySizeTier;
  postsPerWeek?: number;
  followers?: number;
  aiMessage: string;
  status: LeadStatus;
  notes?: string;
  noteEntries?: LeadNoteEntry[];
  activity?: LeadActivityEntry[];
  tags?: string[];
  nextFollowUpAt?: string;
  lastContactedAt?: string;
  notFitReason?: string;
  rawText?: string;
  workspaceId?: string;
  createdAt: string;
  lastSeenAt?: string;
  sourcePlatform?: LeadPlatform;
  sourceUrl?: string;
  /** Verbatim excerpt from the source (post title, bio, snippet) so the lead can be verified */
  sourceSnippet?: string;
  linkedinHeadline?: string;
  linkedinCompany?: string;
  linkedinDescription?: string;
  linkedinDiscoveryQuery?: string;
  qualificationExplanation?: string;
  qualificationCategory?: "hot" | "warm" | "cold";
  serviceOpportunity?: string;
  outreachAngle?: string;
  /** The exact hiring phrase matched in the source text, e.g. "[Hiring]" or "looking for" */
  hiringSignal?: string;
  budgetSignal?: string;
  niche?: string;
  dedupeKey?: string;
  hookContext?: LeadHookContext;
  messages?: LeadMessages;
  freshAt?: string;
  autopilotRunId?: string;
};

export type LeadFilters = {
  workspaceId?: string;
  search?: string;
  niche?: string;
  location?: string;
  keywords?: string;
  companySize?: CompanySizeTier | "all";
  emailStatus?: "all" | "verified" | "risky" | "invalid";
  qualificationCategory?: "all" | "hot" | "warm" | "cold";
  type?: LeadType | "all";
  platform?: LeadPlatform | "all";
  country?: string;
  tag?: string;
  minScore?: number;
  maxScore?: number;
  hasWhatsApp?: boolean;
  hasEmail?: boolean;
  hasContact?: boolean;
  missingFollowUp?: boolean;
  freshToday?: boolean;
  dateFrom?: string;
  dateTo?: string;
  status?: LeadStatus | "all";
  qualityOnly?: boolean;
  showLowScore?: boolean;
  sortBy?: string;
  sortDir?: "asc" | "desc";
  savedOnly?: boolean;
  page?: number;
  pageSize?: number;
};

export type SavedView = {
  id: string;
  workspaceId: string;
  name: string;
  filters: LeadFilters;
  createdAt: string;
};

export type SearchLeadsParams = {
  /** Comma-separated niches are supported, e.g. "fashion, food, real estate" */
  niche: string;
  keywords?: string;
  /** Comma-separated keywords to exclude (e.g. "agency, freelancer, enterprise"). */
  excludeKeywords?: string;
  companySize?: CompanySizeTier | "all";
  minScore?: number;
  clientTypes: LeadType[];
  platforms?: LeadPlatform[];
  /** Legacy single-country field. Prefer `countries`. */
  country: string;
  /** Target countries (multi-select). Empty = no country filter. */
  countries?: string[];
  /** Countries that must never appear in results. */
  excludedCountries?: string[];
  city: string;
  count: 10 | 25 | 50 | 100;
  /** Name of the editor the outreach is written for (e.g. "Vanessa") */
  clientName?: string;
  workspaceId?: string;
  /** Short description of the editor's offer, used in outreach copy */
  offer?: string;
  /** When false, returns leads for preview without auto-saving to MongoDB. Defaults to true. */
  saveToCrm?: boolean;
  /** When true (default), filters out leads already in CRM or pending/discarded review before slicing to count. */
  excludeExisting?: boolean;
  /** Zero-based run/page counter used by connectors to paginate and rotate query angles across runs. */
  runIndex?: number;
  /** ISO timestamp; connectors that support freshness filters restrict results to items after this time. */
  sinceIso?: string;
  targetJobTitles?: string[];
  targetCities?: string[];
  searchDepth?: "basic" | "advanced";
  maxQueries?: number;
  streamProgress?: boolean;
  queriesUsed?: number;
  /** Internal callback used by the search route to stream LinkedIn progress. */
  onLinkedInProgress?: (progress: LinkedInSearchProgress) => void;
  /** Internal request signal used to cancel upstream search calls. */
  requestSignal?: AbortSignal;
  /** Internal stable ID used while a search campaign is being staged. */
  searchRunId?: string;
  requireSaaSMatch?: boolean;
};

export interface LinkedInSearchProgress {
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  totalQueries: number;
  queriesCompleted: number;
  queryUsage: number;
  leadsDiscovered: number;
  duplicateLeadsRemoved: number;
  qualifiedLeads: number;
  currentQuery?: string;
  leads?: Lead[];
  message?: string;
}

export type SourceStat = {
  platform: LeadPlatform;
  label: string;
  /** Raw leads returned by the connector */
  returned: number;
  /** Leads kept after country + quality filtering (before final count cap) */
  kept: number;
  warning?: string;
  timedOut?: boolean;
};

export type SearchRun = {
  id: string;
  niche: string;
  clientTypes: LeadType[];
  platforms: LeadPlatform[];
  country: string;
  countries?: string[];
  excludedCountries?: string[];
  city: string;
  requestedCount: number;
  insertedCount: number;
  updatedCount: number;
  duplicatesSkipped?: number;
  warnings: string[];
  sourceStats?: SourceStat[];
  targetJobTitles?: string[];
  targetCities?: string[];
  searchDepth?: "basic" | "advanced";
  queriesUsed?: number;
  requestedJobTitles?: string[];
  createdAt: string;
  pendingCount?: number;
  savedCount?: number;
  discardedCount?: number;
  reviewedAt?: string;
};

export interface PendingLead {
  id: string;
  workspaceId: string;
  searchRunId: string;
  lead: Lead;
  reviewStatus: "pending";
  duplicateOfId?: string;
  createdAt: string;
  expiresAt: Date;
}

export type AutopilotSchedule = "off" | "daily" | "weekly";

export interface SavedSearch {
  id: string;
  workspaceId: string;
  name: string;
  params: SearchLeadsParams;
  schedule: AutopilotSchedule;
  runAtHour: number;
  timezone: string;
  minScore: number;
  maxLeadsPerRun: number;
  digestEmail?: string;
  active: boolean;
  runningLockAt?: string | null;
  lastRunAt?: string;
  nextRunAt?: string;
  runCount?: number;
  createdAt: string;
}

export interface AutopilotRunSourceStat {
  source: LeadPlatform;
  label: string;
  found: number;
  error?: string;
}

export interface AutopilotRun {
  id: string;
  savedSearchId: string;
  workspaceId: string;
  startedAt: string;
  finishedAt: string;
  perSource: AutopilotRunSourceStat[];
  newLeadIds: string[];
  duplicatesSkipped: number;
  status: "ok" | "partial" | "failed";
  digestStatus?: "sent" | "skipped_zero" | "skipped_no_smtp" | "failed";
  digestError?: string;
  error?: string;
}

export interface WorkspaceSmtpSettings {
  workspaceId: string;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromEmail: string;
  fromName?: string;
  dailyCap?: number;
  delaySeconds?: number;
  maxRetries?: number;
  imapHost?: string;
  imapPort?: number;
  imapSecure?: boolean;
  imapUser?: string;
  imapPass?: string;
  reviewAutopilotLeads?: boolean;
  businessProfile?: WorkspaceBusinessProfile;
  updatedAt: string;
}

export interface WorkspaceBusinessProfile {
  businessName: string;
  offer: string;
  valueProposition: string;
  idealCustomer: string;
  niches: string[];
  clientTypes: LeadType[];
  tone: string;
}

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  company?: string;
  role?: "owner" | "demo";
  isDemo?: boolean;
  leadLimit?: number;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface PasswordResetToken {
  id: string;
  userId: string;
  email: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: string;
  createdAt: string;
}

export interface CampaignFollowUpStep {
  step: number;
  delayDays: number;
  subject: string;
  body: string;
}

export type CampaignStatus = "draft" | "running" | "paused" | "completed";
export type CampaignEmailStatus =
  | "queued"
  | "sending"
  | "sent"
  | "failed"
  | "bounced"
  | "replied"
  | "cancelled";

export interface Campaign {
  id: string;
  workspaceId: string;
  name: string;
  status: CampaignStatus;
  subject: string;
  body: string;
  useAiPitch: boolean;
  followUps: CampaignFollowUpStep[];
  delaySeconds: number;
  dailyCap: number;
  totalRecipients: number;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignEmail {
  id: string;
  campaignId: string;
  workspaceId: string;
  leadId: string;
  leadName: string;
  toEmail: string;
  step: number;
  subject: string;
  body: string;
  status: CampaignEmailStatus;
  scheduledFor: string;
  sentAt?: string;
  openedAt?: string;
  openCount?: number;
  repliedAt?: string;
  bouncedAt?: string;
  messageId?: string;
  attempts: number;
  maxAttempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SuppressionEntry {
  id: string;
  workspaceId: string;
  email: string;
  reason: "unsubscribed" | "bounced" | "manual";
  sourceCampaignId?: string;
  createdAt: string;
}
