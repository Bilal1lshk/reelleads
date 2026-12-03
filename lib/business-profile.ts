import { DEFAULT_BUSINESS_PROFILE } from "@/lib/config";
import { getWorkspaceSettingsCollection, isMongoConfigured } from "@/lib/mongodb";
import type { WorkspaceBusinessProfile } from "@/types/lead";

export async function getWorkspaceBusinessProfile(
  workspaceId: string
): Promise<WorkspaceBusinessProfile> {
  if (!isMongoConfigured()) return DEFAULT_BUSINESS_PROFILE;

  const settings = await getWorkspaceSettingsCollection();
  const doc = await settings.findOne(
    { workspaceId },
    { projection: { _id: 0, businessProfile: 1 } }
  );
  return {
    ...DEFAULT_BUSINESS_PROFILE,
    ...doc?.businessProfile,
  };
}
