import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { MongoClient } from "mongodb";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is required in .env");
  process.exit(1);
}

const dbName = process.env.MONGODB_DB_NAME || "nicheleads";
const client = new MongoClient(uri);

const DEMO_EMAIL = "demo@nicheleads.io";
const DEMO_PASS = "Demo1234!";
const DEMO_USER_ID = "usr_demo_client";

try {
  await client.connect();
  const db = client.db(dbName);
  const users = db.collection("users");
  const nowIso = new Date().toISOString();

  await users.updateOne(
    { email: DEMO_EMAIL },
    {
      $setOnInsert: {
        id: DEMO_USER_ID,
        email: DEMO_EMAIL,
        name: "Alex Demo",
        company: "NicheLeads Client Demo",
        createdAt: nowIso,
      },
      $set: {
        passwordHash: await bcrypt.hash(DEMO_PASS, 10),
        updatedAt: nowIso,
      },
    },
    { upsert: true }
  );

  const user = await users.findOne({ email: DEMO_EMAIL });
  const workspaceId = user.id;

  const leadsCol = db.collection("leads");
  const existingLeads = await leadsCol.countDocuments({ workspaceId });

  if (existingLeads === 0) {
    const dayMs = 86400_000;
    const ago = (d) => new Date(Date.now() - d * dayMs).toISOString();
    const samples = [
      ["Northstar Apparel Co", "local_brand", "fashion", "New York", "United States", "elena@northstarapparel.com", "https://northstarapparel.com", "exa", 95, "replied", 1, "niche match, location match, type match, verified email, has website, buying intent"],
      ["Veloce SaaS Studio", "agency", "SaaS", "London", "United Kingdom", "marcus@velocesaas.co.uk", "https://velocesaas.co.uk", "linkedin", 92, "meeting_booked", 2, "niche match, location match, type match, verified email, has website, buying intent"],
      ["UrbanNest Realty Group", "local_brand", "real estate", "Austin", "United States", "jordan@urbannestrealty.com", "https://urbannestrealty.com", "tavily", 88, "won", 5, "niche match, location match, type match, verified email, has website"],
      ["Kinetix Performance Coaching", "coach", "fitness", "Toronto", "Canada", "sam@kinetixcoaching.ca", "https://kinetixcoaching.ca", "youtube", 85, "contacted", 3, "niche match, location match, type match, verified email, has website"],
      ["Atelier Lumiere", "local_brand", "fashion", "Berlin", "Germany", "claire@atelierlumiere.de", "https://atelierlumiere.de", "instagram", 82, "new", 1, "niche match, location match, verified email, has website"],
      ["Savor & Spice Kitchen", "local_brand", "food", "Chicago", "United States", "hello@savorandspice.co", "https://savorandspice.co", "tavily", 71, "new", 2, "niche match, location match, role email, has website"],
      ["PeakFlow Creative", "agency", "marketing", "Manchester", "United Kingdom", "liam@peakflowcreative.co.uk", "https://peakflowcreative.co.uk", "reddit", 89, "contacted", 4, "niche match, location match, verified email, buying intent"],
      ["Apex Founders Lab", "coach", "coaching", "Dubai", "United Arab Emirates", "tariq@apexfounderslab.ae", "https://apexfounderslab.ae", "linkedin", 84, "new", 1, "niche match, location match, verified email, has website"],
      ["ByteCraft Dev", "youtuber", "tech", "San Francisco", "United States", "nina@bytecraft.dev", "https://bytecraft.dev", "youtube", 87, "replied", 6, "niche match, location match, verified email, buying intent"],
      ["Maison Botanica", "creator", "beauty", "Paris", "France", "info@maisonbotanica.fr", "https://maisonbotanica.fr", "instagram", 64, "new", 3, "niche match, location match, role email, has website"],
      ["Harborline Media", "agency", "e-commerce", "Los Angeles", "United States", "devon@harborlinemedia.io", "https://harborlinemedia.io", "exa", 96, "new", 0, "niche match, location match, type match, verified email, has website, buying intent"],
      ["Cedar & Stone Homes", "local_brand", "real estate", "Vancouver", "Canada", "maya@cedarstonehomes.ca", "https://cedarstonehomes.ca", "tavily", 79, "contacted", 8, "niche match, location match, verified email, has website"],
    ];

    const leadDocs = samples.map((s, idx) => {
      const [name, type, niche, city, country, email, website, platform, score, status, daysAgo, why] = s;
      const isRole = email.startsWith("hello@") || email.startsWith("info@");
      const createdAt = ago(daysAgo);
      return {
        id: `${workspaceId}-demo-${idx + 1}`,
        workspaceId,
        name,
        type,
        niche,
        city,
        country,
        countryVerified: true,
        email,
        emailVerification: {
          syntaxValid: true,
          mxValid: true,
          isRoleAddress: isRole,
          isDisposable: false,
          status: isRole ? "risky" : "verified",
          checkedAt: createdAt,
        },
        website,
        domain: website.replace(/^https?:\/\//, ""),
        normalizedName: name.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim(),
        score,
        whyThisLead: why,
        matchReasons: why.split(", "),
        status,
        sourcePlatform: platform,
        sourceUrl: website,
        aiMessage: `Hi ${name.split(" ")[0]}, saw your work in ${niche} (${city}) — would love to share a quick sample tailored for ${name}. Open to a quick look?`,
        dedupeKey: `email:${email}`,
        createdAt,
        freshAt: createdAt,
        activity: [{ id: `act-${idx}`, type: "created", detail: `Discovered via ${platform}`, at: createdAt }],
      };
    });

    await leadsCol.insertMany(leadDocs);

    const cmpId = `cmp_${workspaceId}_q4`;
    await db.collection("campaigns").insertOne({
      id: cmpId,
      workspaceId,
      name: "Q4 High-Fit Brand Outreach",
      status: "running",
      subject: "Quick video growth idea for {{company}}",
      body: "Hi {{first_name}},\n\nI saw {{company}} in {{niche}} and put together a quick concept.\n\nBest,\n{{sender}}",
      useAiPitch: false,
      followUps: [
        { step: 1, delayDays: 3, subject: "Re: Quick video growth idea for {{company}}", body: "Just bumping this!" },
        { step: 2, delayDays: 7, subject: "Closing the loop — {{company}}", body: "Last quick note from me." },
      ],
      delaySeconds: 5,
      dailyCap: 50,
      totalRecipients: 6,
      createdAt: ago(5),
      updatedAt: ago(1),
    });

    await db.collection("campaign_emails").insertMany([
      { id: `cem_${crypto.randomUUID()}`, campaignId: cmpId, workspaceId, leadId: leadDocs[0].id, leadName: leadDocs[0].name, toEmail: leadDocs[0].email, step: 0, subject: `Quick video growth idea for ${leadDocs[0].name}`, body: "...", status: "replied", scheduledFor: ago(4), sentAt: ago(4), openedAt: ago(4), openCount: 2, repliedAt: ago(3), attempts: 1, maxAttempts: 3, createdAt: ago(5), updatedAt: ago(3) },
      { id: `cem_${crypto.randomUUID()}`, campaignId: cmpId, workspaceId, leadId: leadDocs[0].id, leadName: leadDocs[0].name, toEmail: leadDocs[0].email, step: 1, subject: `Re: Quick video growth idea for ${leadDocs[0].name}`, body: "...", status: "cancelled", scheduledFor: ago(1), lastError: "Follow-up stopped automatically after reply", attempts: 0, maxAttempts: 3, createdAt: ago(5), updatedAt: ago(3) },
      { id: `cem_${crypto.randomUUID()}`, campaignId: cmpId, workspaceId, leadId: leadDocs[1].id, leadName: leadDocs[1].name, toEmail: leadDocs[1].email, step: 0, subject: `Quick video growth idea for ${leadDocs[1].name}`, body: "...", status: "replied", scheduledFor: ago(4), sentAt: ago(4), openedAt: ago(4), openCount: 3, repliedAt: ago(2), attempts: 1, maxAttempts: 3, createdAt: ago(5), updatedAt: ago(2) },
      { id: `cem_${crypto.randomUUID()}`, campaignId: cmpId, workspaceId, leadId: leadDocs[3].id, leadName: leadDocs[3].name, toEmail: leadDocs[3].email, step: 0, subject: `Quick video growth idea for ${leadDocs[3].name}`, body: "...", status: "sent", scheduledFor: ago(3), sentAt: ago(3), openedAt: ago(2), openCount: 1, attempts: 1, maxAttempts: 3, createdAt: ago(5), updatedAt: ago(3) },
      { id: `cem_${crypto.randomUUID()}`, campaignId: cmpId, workspaceId, leadId: leadDocs[6].id, leadName: leadDocs[6].name, toEmail: leadDocs[6].email, step: 0, subject: `Quick video growth idea for ${leadDocs[6].name}`, body: "...", status: "sent", scheduledFor: ago(2), sentAt: ago(2), attempts: 1, maxAttempts: 3, createdAt: ago(5), updatedAt: ago(2) },
      { id: `cem_${crypto.randomUUID()}`, campaignId: cmpId, workspaceId, leadId: leadDocs[4].id, leadName: leadDocs[4].name, toEmail: leadDocs[4].email, step: 0, subject: `Quick video growth idea for ${leadDocs[4].name}`, body: "...", status: "queued", scheduledFor: new Date(Date.now() + 3600_000).toISOString(), attempts: 0, maxAttempts: 3, createdAt: ago(1), updatedAt: ago(1) },
    ]);

    await db.collection("suppression_list").insertMany([
      { id: `sup_${crypto.randomUUID()}`, workspaceId, email: "unsubscribed-lead@example.org", reason: "unsubscribed", sourceCampaignId: cmpId, createdAt: ago(2) },
      { id: `sup_${crypto.randomUUID()}`, workspaceId, email: "bounced-inbox@oldcompany.net", reason: "bounced", sourceCampaignId: cmpId, createdAt: ago(3) },
    ]);
  }

  console.log(`Seeded demo account: ${DEMO_EMAIL} / ${DEMO_PASS} (workspace: ${workspaceId})`);
} finally {
  await client.close();
}
