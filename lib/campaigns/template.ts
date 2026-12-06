import type { Lead } from "@/types/lead";

export function extractFirstName(name?: string | null): string {
  const clean = (name || "").trim();
  if (!clean) return "there";
  const first = clean.split(/\s+/)[0] || clean;
  return first.replace(/[^a-zA-Z'-]/g, "") || clean;
}

export function extractCompanyName(lead: Partial<Lead>): string {
  if (lead.name?.trim()) return lead.name.trim();
  if (lead.domain?.trim()) return lead.domain.trim();
  if (lead.website?.trim()) {
    return lead.website
      .trim()
      .replace(/^https?:\/\/(www\.)?/, "")
      .split("/")[0] || "your team";
  }
  return "your team";
}

export function renderCampaignTemplate(
  template: string,
  lead: Partial<Lead>,
  options: {
    senderName?: string;
    unsubscribeUrl?: string;
    portfolioLink?: string;
  } = {}
): string {
  const firstName = extractFirstName(lead.name);
  const company = extractCompanyName(lead);
  const sender = options.senderName?.trim() || "Team";
  const unsubUrl = options.unsubscribeUrl || "#";
  const product = lead.name?.trim() || company || "your product";
  const portfolio = options.portfolioLink?.trim() || "[portfolio link]";

  return template
    .replace(/\{\{\s*first_name\s*\}\}/gi, firstName)
    .replace(/\{\{\s*company\s*\}\}/gi, company)
    .replace(/\{\{\s*product\s*\}\}/gi, product)
    .replace(/\{\{\s*portfolio_link\s*\}\}/gi, portfolio)
    .replace(/\{\{\s*name\s*\}\}/gi, lead.name?.trim() || "there")
    .replace(/\{\{\s*niche\s*\}\}/gi, lead.niche?.trim() || "your industry")
    .replace(/\{\{\s*city\s*\}\}/gi, lead.city?.trim() || "")
    .replace(/\{\{\s*country\s*\}\}/gi, lead.country?.trim() || "")
    .replace(/\{\{\s*website\s*\}\}/gi, lead.website?.trim() || "")
    .replace(/\{\{\s*sender\s*\}\}/gi, sender)
    .replace(/\{\{\s*aiMessage\s*\}\}/gi, lead.aiMessage?.trim() || "")
    .replace(/\{\{\s*unsubscribe_url\s*\}\}/gi, unsubUrl);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildCampaignEmailContent(params: {
  rawBody: string;
  unsubscribeUrl: string;
  openTrackUrl?: string;
}): { text: string; html: string } {
  const hasUnsub =
    params.rawBody.includes(params.unsubscribeUrl) ||
    /unsubscribe/i.test(params.rawBody);

  const text = hasUnsub
    ? params.rawBody
    : `${params.rawBody.trim()}\n\n---\nIf you prefer not to receive future emails, unsubscribe here: ${params.unsubscribeUrl}`;

  const bodyHtml = escapeHtml(params.rawBody.trim()).replace(/\r?\n/g, "<br />");
  const footerHtml = hasUnsub
    ? ""
    : `<hr style="margin-top:24px;border:none;border-top:1px solid #e5e7eb;" /><p style="font-size:12px;color:#6b7280;">If you prefer not to receive future emails, <a href="${escapeHtml(
        params.unsubscribeUrl
      )}" style="color:#4f46e5;">unsubscribe here</a>.</p>`;

  const pixelHtml = params.openTrackUrl
    ? `<img src="${escapeHtml(
        params.openTrackUrl
      )}" width="1" height="1" alt="" style="display:none;width:1px;height:1px;" />`
    : "";

  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.55;color:#111827;">${bodyHtml}${footerHtml}${pixelHtml}</div>`;

  return { text, html };
}
