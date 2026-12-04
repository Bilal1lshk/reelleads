import Link from "next/link";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { LeadsTableView } from "@/components/leads-table-view";

export default function LeadsPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Leads"
        description="Every prospect in your workspace. Filter, qualify, and open any lead to see the full context."
        actions={
          <Button size="sm" asChild>
            <Link href="/search">
              <Search className="h-3.5 w-3.5" strokeWidth={1.8} />
              Find leads
            </Link>
          </Button>
        }
      />
      <LeadsTableView />
    </div>
  );
}
