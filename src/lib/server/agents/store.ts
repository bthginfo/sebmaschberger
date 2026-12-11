import { agentHelp } from "./help";
import "server-only";
import { createHash } from "node:crypto";
import {
  AppError,
  commitAgentOperation,
  consumeQuota,
  countRecords,
  getDraftConfig,
  pruneModuleRecords,
  getRecord,
  getSettings,
  getState,
} from "@/lib/db";
import { defaultAnalyticsFilters } from "@/lib/analytics/model";
import { agentTextTargets, patchAgentText } from "@/lib/agents/text";
import { applyAssistantPagePlan, assistantSectionCatalog } from "@/lib/assistant/pages";
import { socialProjectFromSuggestion } from "@/lib/social/assistant";
import { websiteSchema } from "@/lib/validation";
import { analytics } from "../analytics/store";
import { readSocialBrand, requireSocialEnabled, assertSocialSources } from "../social/store";
import { emptyProject, saveProjectState } from "../social/state";
import { AgentAccessError, type AgentGrant } from "./access";
import { agentAccess } from "./access-store";
export { agentAccess };
import {
  buildPresentation,
  finishAgentState,
  finishPresentation,
  getPresentation,
  listComments,
  listPresentations,
  nextAgentState,
  requirePresentationStudio,
  storedPresentation,
  type Actor as PresentationActor,
} from "@/lib/presentations/store";
import {
  applySlideOperations,
  catalogue,
  deckReport,
  guideSections,
  presentationLinks,
  scriptFromOutline,
} from "@/lib/presentations/agent";
import { validateDeck } from "@/lib/presentations/validate";
import { normalizeScript } from "@/lib/presentations/merge";
import { presentationStudioEnabledIn } from "@/lib/presentations/enabled";
/** The tools of an MCP request: presentation tools only while the Presentation Studio is switched on. */
export async function agentToolsNow(): Promise<AgentToolAdapter> {
  return { ...agentTools, presentationsAvailable: presentationStudioEnabledIn(await getDraftConfig()) };
}
import type { AgentToolAdapter } from "./transport";
const guard = (g: AgentGrant) => ({ collection: "mcp-control", id: "main", expected: g.control, notAfter: g.notAfter });
function operation(g: AgentGrant, name: string, input: { operationId: string }) {
  return {
    guard: guard(g),
    receiptId: g.keyId + ":" + input.operationId,
    hash: createHash("sha256")
      .update(name + "\0" + JSON.stringify(input))
      .digest("hex"),
  };
}
async function replay(g: AgentGrant, name: string, input: { operationId: string }) {
  const op = operation(g, name, input),
    previous = await getRecord<{ hash: string; result: Record<string, unknown> }>("mcp-operations", op.receiptId);
  if (previous) {
    if (previous.hash !== op.hash)
      throw new AgentAccessError("Diese Vorgangskennung wurde bereits für andere Angaben verwendet.");
    return previous.result;
  }
  return null;
}
async function pageSelection(pageId: string, sectionId?: string) {
  const state = await getState(),
    page = state.draft.pages.find(p => p.id === pageId);
  if (!page) throw new AppError("Diese Seite wurde nicht gefunden.", 404);
  const section = sectionId ? page.sections.find(s => s.id === sectionId) : undefined;
  if (sectionId && !section) throw new AppError("Dieser Abschnitt wurde nicht gefunden.", 404);
  return { state, page, section };
}
// ---- Presentation Studio ----------------------------------------------------------------------------------------------
/**
 * Limits that keep one connection from filling the database (Neon free tier, 0.5 GB): every presentation write of an agent
 * counts its input against 20 MB a day per key or connection, and an agent creates no presentation once 150 exist. Work in
 * the studio itself is not limited by this; versions per presentation are capped by the store.
 */
export const AGENT_WRITE_KB_PER_DAY = 20 * 1024;
export const AGENT_MAX_PRESENTATIONS = 150;
async function agentWriteQuota(g: AgentGrant, input: unknown) {
  try {
    await consumeQuota(
      "mcp-write-kb:" + g.keyId,
      Buffer.byteLength(JSON.stringify(input)) / 1024,
      AGENT_WRITE_KB_PER_DAY,
      86400,
    );
  } catch (error) {
    if (error instanceof AppError && error.status === 429)
      throw new AgentAccessError(
        "Das Tageskontingent für Änderungen durch diesen KI-Zugang ist aufgebraucht (20 MB am Tag). Morgen geht es weiter; im Studio lässt sich jederzeit selbst weiterarbeiten.",
        429,
        "AGENT_QUOTA",
      );
    throw error;
  }
}
/** The agent acts with the rights of the CMS owner who issued the key; versions and presence name the key. */
const agentActor = (g: AgentGrant): PresentationActor & { kind: "admin" } => ({
  kind: "admin",
  person: {
    id: "agent:" + g.keyId,
    name: "KI-Agent (" + (g.control.keys.find(k => k.id === g.keyId)?.label ?? "MCP") + ")",
  },
  siteRole: "owner",
});
const presentationTools: NonNullable<AgentToolAdapter["presentations"]> = {
  list: async (g, { query, archived }) => {
    await requirePresentationStudio();
    const q = (query ?? "").toLowerCase();
    return {
      presentations: (await listPresentations(agentActor(g), { query: q }))
        .filter(p => (archived ? true : !p.archivedAt))
        .slice(0, 100)
        .map(({ thumbnail: _t, role: _r, ...p }) => p),
    };
  },
  read: async (g, { id }) => {
    await requirePresentationStudio();
    const actor = agentActor(g),
      p = await getPresentation(id, actor),
      comments = await listComments(id, actor);
    const report = deckReport(p.script);
    return {
      id: p.id,
      revision: p.revision,
      updatedAt: p.updatedAt,
      updatedBy: p.updatedBy.name,
      brand: p.brand,
      script: p.script,
      assets: Object.keys(p.assets),
      ...report,
      title: p.title,
      openComments: comments
        .filter(c => !c.resolvedAt && !c.parent)
        .slice(0, 50)
        .map(c => ({ slide: c.slide, text: c.text, author: c.author.name })),
      links: await presentationLinks(p.id),
    };
  },
  validate: async (_g, { script }) => {
    await requirePresentationStudio();
    const checked = validateDeck(script);
    return {
      ok: checked.ok,
      tidied: checked.tidied,
      slides: checked.slides,
      title: checked.title,
      issues: checked.issues.slice(0, 80),
      script: checked.tidied ? checked.script : undefined,
    };
  },
  catalog: async (_g, input) => {
    await requirePresentationStudio();
    return catalogue(input);
  },
  guide: async (_g, { sections }) => {
    await requirePresentationStudio();
    return { brand: await getDraftConfigName(), sections: await guideSections(sections) };
  },
  link: async (g, { id }) => {
    await requirePresentationStudio();
    await getPresentation(id, agentActor(g));
    return presentationLinks(id);
  },
  create: async (g, input) => {
    await agentWriteQuota(g, input);
    const previous = await replay(g, "presentation-create", input);
    if (previous) return previous;
    if ((await countRecords("presentations")) >= AGENT_MAX_PRESENTATIONS)
      throw new AppError(
        `Es gibt bereits ${AGENT_MAX_PRESENTATIONS} Präsentationen. Bitte im Studio ältere löschen, bevor ein KI-Agent neue anlegt.`,
        409,
      );
    const actor = agentActor(g),
      compact = createHash("sha256")
        .update(g.keyId + ":" + input.operationId)
        .digest("hex"),
      id = [
        compact.slice(0, 8),
        compact.slice(8, 12),
        "4" + compact.slice(13, 16),
        "a" + compact.slice(17, 20),
        compact.slice(20, 32),
      ].join("-");
    const script =
        input.script ??
        scriptFromOutline({
          title: input.title,
          lang: input.lang ?? input.outline!.lang,
          subtitle: input.outline!.subtitle,
          slides: input.outline!.slides,
        }),
      checked = validateDeck(script);
    if (!checked.ok)
      throw new AppError(
        "Das Skript enthält Fehler: " +
          checked.issues
            .filter(i => i.severity === "error")
            .map(i => i.message)
            .join(" "),
        422,
      );
    const record = await buildPresentation(
      { title: input.title, source: "agent", script: checked.script, lang: input.lang },
      actor,
      id,
    );
    const result = await commitAgentOperation({
      ...operation(g, "presentation-create", input),
      record: { collection: "presentations", id, data: record },
      result: {
        id,
        revision: 1,
        title: record.title,
        slides: record.slides,
        saved: "presentation",
        issues: checked.issues.filter(i => i.severity !== "hint").slice(0, 40),
        links: await presentationLinks(id),
      },
    });
    await finishPresentation(record, "Angelegt von einem KI-Agenten", actor).catch(() => {});
    return result;
  },
  update: async (g, input) => {
    await agentWriteQuota(g, input);
    const previous = await replay(g, "presentation-update", input);
    if (previous) return previous;
    const actor = agentActor(g);
    await requirePresentationStudio();
    const record = await storedPresentation(input.id);
    if (!record) throw new AppError("Diese Präsentation wurde nicht gefunden.", 404);
    if (record.revision !== input.baseRevision)
      throw new AppError(
        "Die Präsentation wurde inzwischen geändert (Revision " + record.revision + "). Bitte erneut lesen.",
        409,
      );
    let script: string;
    try {
      script = input.script ? validateDeck(input.script).script : applySlideOperations(record.script, input);
    } catch (error) {
      throw new AppError(error instanceof Error ? error.message : "Die Folien konnten nicht geändert werden.", 422);
    }
    const checked = validateDeck(script, { tidy: false });
    if (!checked.ok)
      throw new AppError(
        "Das Skript enthält Fehler: " +
          checked.issues
            .filter(i => i.severity === "error")
            .map(i => i.message)
            .join(" "),
        422,
      );
    const next = nextAgentState(record, normalizeScript(script).script, actor);
    const result = await commitAgentOperation({
      ...operation(g, "presentation-update", input),
      record: { collection: "presentations", id: record.id, data: next, expected: record },
      result: {
        id: record.id,
        revision: next.revision,
        slides: next.slides,
        saved: "presentation",
        outline: deckReport(next.script).outline,
        issues: checked.issues.filter(i => i.severity !== "hint").slice(0, 40),
        version: "Der vorige Stand liegt als Version „Vor der Änderung durch einen KI-Agenten“ im CMS.",
      },
    });
    // Version of the replaced state, merge base and file cleanup only after the commit: a refused one leaves nothing behind.
    await finishAgentState(record, next, actor).catch(() => {});
    return result;
  },
};
async function getDraftConfigName() {
  return (await getDraftConfig()).name || "Website";
}

export const agentTools: AgentToolAdapter = {
  presentations: presentationTools,
  workspace: async () => {
    const state = await getState();
    return {
      revision: state.revision,
      name: state.draft.config.name,
      pages: state.draft.pages.map(p => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        sections: p.sections.map(s => ({ id: s.id, type: s.type, name: s.name })),
      })),
      sectionLibrary: assistantSectionCatalog(state.draft),
      modules: {
        social: Boolean(state.draft.config.modules?.socialStudio?.enabled),
        shop: Boolean(state.draft.config.modules?.commerce?.enabled),
      },
      writes: "Entwürfe; Veröffentlichung erfolgt separat im CMS.",
    };
  },
  page: async (_g, input) => {
    const { state, page, section } = await pageSelection(input.pageId, input.sectionId);
    return {
      revision: state.revision,
      page: { id: page.id, title: page.title, slug: page.slug },
      sections: (section ? [section] : page.sections).map(s => ({
        id: s.id,
        type: s.type,
        fields: agentTextTargets(s.content),
      })),
    };
  },
  help: async (_g, { topic, question }) => agentHelp(topic, question, true),
  updateText: async (g, input) => {
    const previous = await replay(g, "text", input);
    if (previous) return previous;
    const { state, page, section } = await pageSelection(input.pageId, input.sectionId);
    if (state.revision !== input.baseRevision)
      throw new AppError("Der Entwurf wurde inzwischen geändert. Bitte erneut lesen.", 409);
    const updated = patchAgentText(section!.content, input),
      content = {
        ...state.draft,
        pages: state.draft.pages.map(p =>
          p.id === page.id
            ? { ...p, sections: p.sections.map(s => (s.id === section!.id ? { ...s, content: updated } : s)) }
            : p,
        ),
      };
    websiteSchema.parse(content);
    return commitAgentOperation({
      ...operation(g, "text", input),
      draft: { content, revision: input.baseRevision },
      result: { revision: input.baseRevision + 1, pageId: page.id, sectionId: section!.id, saved: "draft" },
    });
  },
  createPage: async (g, input) => {
    const previous = await replay(g, "page", input);
    if (previous) return previous;
    const state = await getState();
    if (state.revision !== input.baseRevision)
      throw new AppError("Der Entwurf wurde inzwischen geändert. Bitte erneut lesen.", 409);
    const next = applyAssistantPagePlan(state.draft, input.page, "mcp", "mcp");
    return commitAgentOperation({
      ...operation(g, "page", input),
      draft: { content: next.content, revision: input.baseRevision },
      result: { revision: input.baseRevision + 1, pageId: next.page.id, slug: next.page.slug, saved: "draft" },
    });
  },
  createSocial: async (g, input) => {
    const previous = await replay(g, "social", input);
    if (previous) return previous;
    const config = await requireSocialEnabled(),
      { brand } = await readSocialBrand(config);
    if (input.brand && input.brand !== brand.name)
      throw new AppError("Bitte den Namen der verfügbaren Marke verwenden.");
    const project = socialProjectFromSuggestion(brand, input);
    const compact = createHash("sha256")
      .update(g.keyId + ":" + input.operationId)
      .digest("hex");
    project.id = [
      compact.slice(0, 8),
      compact.slice(8, 12),
      "4" + compact.slice(13, 16),
      "a" + compact.slice(17, 20),
      compact.slice(20, 32),
    ].join("-");
    await assertSocialSources(project);
    const data = saveProjectState(
      emptyProject(),
      { project, baseRevision: 0, idempotencyKey: project.id },
      new Date().toISOString(),
    );
    return commitAgentOperation({
      ...operation(g, "social", input),
      record: { collection: "social-projects", id: project.id, data },
      result: { id: project.id, revision: 1, title: project.title, saved: "draft", published: false },
    });
  },
  analytics: async (_g, input) =>
    analytics.report({ ...defaultAnalyticsFilters(), ...input } as ReturnType<typeof defaultAnalyticsFilters>),
};
export async function agentEndpoint() {
  return new URL("/api/mcp", (await getSettings()).siteUrl).href;
}

export const cleanupAgentAudit = () =>
  pruneModuleRecords("mcp-audit", new Date(Date.now() - 90 * 86400000).toISOString(), "at");
