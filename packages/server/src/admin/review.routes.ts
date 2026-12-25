import {
  addAiNote,
  approveBusinessDraft,
  approveProposal,
  countNewMessages,
  deleteMessage,
  discardBusinessDraft,
  editBusinessDraft,
  finishAiNote,
  getBusinessProfile,
  getItemNote,
  getProposalChanges,
  getProposedPage,
  getReviewChanges,
  listAiNotes,
  listApprovals,
  listMessages,
  removeAiNote,
  saveItemNote,
  sendBackBusinessDraft,
  sendBackProposal,
  updateBusinessProfile,
  updateMessageStatus,
} from "@pagewell/core";
import {
  AiNoteListQuerySchema,
  BusinessDraftActionSchema,
  BusinessDraftEditSchema,
  BusinessDraftSendBackSchema,
  BusinessProfileSchema,
  CreateAiNoteInputSchema,
  IdParamSchema,
  MessageListQuerySchema,
  MessageUpdateSchema,
  ProposalApproveSchema,
  ProposalSendBackSchema,
  ReviewItemParamSchema,
  SaveItemNoteInputSchema,
  WaitingPageQuerySchema,
} from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";
import { drawWaitingPage } from "../site/waiting-page.js";

const id = validate("param", IdParamSchema);

// What waits for a person: drafts to approve, AI proposals, the Business and voice draft, notes for the
// AI and visitor messages. The services check the rights; approving and sending back is for people only.
export const approvalsRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", async (c) => c.json(await listApprovals(c.get("deps"), c.get("actor"))))
  .get("/:type/:id/changes", validate("param", ReviewItemParamSchema), async (c) => {
    const { type, id } = c.req.valid("param");
    return c.json(await getReviewChanges(c.get("deps"), c.get("actor"), type, id));
  })
  .get("/page/:id/preview", id, validate("query", WaitingPageQuerySchema), async (c) => {
    const { locale } = c.req.valid("query");
    return c.json(await drawWaitingPage(c.get("deps"), c.get("actor"), c.req.valid("param").id, locale));
  });

export const proposalsRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/:id/page", id, async (c) =>
    c.json(await getProposedPage(c.get("deps"), c.get("actor"), c.req.valid("param").id)),
  )
  .get("/:id/changes", id, async (c) =>
    c.json(await getProposalChanges(c.get("deps"), c.get("actor"), c.req.valid("param").id)),
  )
  .post("/:id/approve", id, validate("json", ProposalApproveSchema), async (c) =>
    c.json(
      await approveProposal(c.get("deps"), c.get("actor"), c.req.valid("param").id, c.req.valid("json")),
    ),
  )
  .post("/:id/send-back", id, validate("json", ProposalSendBackSchema), async (c) =>
    c.json(
      await sendBackProposal(c.get("deps"), c.get("actor"), c.req.valid("param").id, c.req.valid("json")),
    ),
  );

export const businessRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", async (c) => c.json(await getBusinessProfile(c.get("deps"), c.get("actor"))))
  .put("/", validate("json", BusinessProfileSchema), async (c) =>
    c.json(await updateBusinessProfile(c.get("deps"), c.get("actor"), c.req.valid("json"))),
  )
  // "Edit first": a person changes the draft they saw before approving it.
  .put("/draft", validate("json", BusinessDraftEditSchema), async (c) =>
    c.json(await editBusinessDraft(c.get("deps"), c.get("actor"), c.req.valid("json"))),
  )
  .post("/draft/approve", validate("json", BusinessDraftActionSchema), async (c) =>
    c.json(await approveBusinessDraft(c.get("deps"), c.get("actor"), c.req.valid("json"))),
  )
  .post("/draft/send-back", validate("json", BusinessDraftSendBackSchema), async (c) =>
    c.json(await sendBackBusinessDraft(c.get("deps"), c.get("actor"), c.req.valid("json"))),
  )
  .post("/draft/discard", validate("json", BusinessDraftActionSchema), async (c) =>
    c.json(await discardBusinessDraft(c.get("deps"), c.get("actor"), c.req.valid("json"))),
  );

export const aiNotesRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", AiNoteListQuerySchema), async (c) =>
    c.json({ items: await listAiNotes(c.get("deps"), c.get("actor"), c.req.valid("query")) }),
  )
  .post("/", validate("json", CreateAiNoteInputSchema), async (c) =>
    c.json(await addAiNote(c.get("deps"), c.get("actor"), c.req.valid("json")), 201),
  )
  .get("/items/:id", id, async (c) =>
    c.json({ note: await getItemNote(c.get("deps"), c.get("actor"), c.req.valid("param").id) }),
  )
  .put("/items/:id", id, validate("json", SaveItemNoteInputSchema), async (c) =>
    c.json({
      note: await saveItemNote(c.get("deps"), c.get("actor"), c.req.valid("param").id, c.req.valid("json")),
    }),
  )
  .post("/:id/done", id, async (c) =>
    c.json(await finishAiNote(c.get("deps"), c.get("actor"), c.req.valid("param").id)),
  )
  .delete("/:id", id, async (c) => {
    await removeAiNote(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  });

export const messagesRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/", validate("query", MessageListQuerySchema), async (c) =>
    c.json({ items: await listMessages(c.get("deps"), c.get("actor"), c.req.valid("query")) }),
  )
  .get("/counts", async (c) => c.json(await countNewMessages(c.get("deps"), c.get("actor"))))
  .put("/:id", id, validate("json", MessageUpdateSchema), async (c) => {
    await updateMessageStatus(
      c.get("deps"),
      c.get("actor"),
      c.req.valid("param").id,
      c.req.valid("json").status,
    );
    return c.body(null, 204);
  })
  .delete("/:id", id, async (c) => {
    await deleteMessage(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  });
