/**
 * Every MCP tool name the texts of this package send the AI to. The MCP package checks that each one is a
 * registered tool, so a renamed tool cannot leave a guide pointing at nothing. A test here keeps the list
 * equal to the snake_case names in the texts (change operations such as `set_look` are field values, not tools).
 */
export const NAMED_TOOLS = [
  "change_website",
  "check_seo",
  "check_website",
  "create_draft_page",
  "create_draft_post",
  "get_guide",
  "get_page",
  "get_post",
  "get_site_data",
  "get_site_info",
  "get_started",
  "get_theme",
  "get_upload_link",
  "get_website",
  "list_ai_notes",
  "list_categories",
  "list_media",
  "list_pages",
  "list_pending_reviews",
  "list_posts",
  "mark_ai_note_done",
  "preview_theme",
  "propose_category",
  "propose_change",
  "propose_tag",
  "save_business_draft",
  "search_content",
  "submit_for_review",
  "suggest_tags",
  "undo_my_change",
  "update_draft_page",
  "update_draft_post",
  "update_media_alt",
  "upload_media_from_url",
  "upload_media_to_draft",
  "withdraw_submission",
] as const;
export type NamedTool = (typeof NAMED_TOOLS)[number];
