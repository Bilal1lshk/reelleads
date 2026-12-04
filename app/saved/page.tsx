import { PageHeader } from "@/components/ui/page-header";
import { LeadsTableView } from "@/components/leads-table-view";

export default function SavedPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Saved lists"
        description="Leads you bookmarked for follow-up, kept in one place."
      />
      <LeadsTableView savedOnly />
    </div>
  );
}
