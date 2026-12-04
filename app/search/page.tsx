import { PageHeader } from "@/components/ui/page-header";
import { LeadSearchForm } from "@/components/lead-search-form";

export default function SearchPage() {
  return (
    <div className="mx-auto max-w-[1096px] space-y-5 pb-28 lg:pb-6">
      <PageHeader
        title="Find leads"
        description="Describe your ideal client, pick the sources to scan, and NicheLeads will assemble a scored list."
      />
      <LeadSearchForm />
    </div>
  );
}
