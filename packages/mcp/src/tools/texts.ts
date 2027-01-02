// Sentences several tool descriptions share, so the AI reads the same words everywhere.

/** Write tools answer briefly. */
export const ANSWERS =
  "Answers with id, status, updatedAt, the fields you sent (changed) and reviewUrl (the admin link for the owner); read it back with the get tool.";

/** The post fields beside `translations`, named so the AI need not guess them. */
export const POST_FIELDS =
  "Beside `translations`: `categoryId` (one id from list_categories), `tagIds` (ids of existing tags: suggest_tags), `coverMediaId` (a photo id from upload_media_to_draft or list_media) and `featured` (true marks an important post, for sections that show only featured posts; only when the owner wants it).";

export const UPLOAD_ORDER =
  "Photos first: upload_media_to_draft, then create the post with the ids, then submit_for_review.";

/** Appended to the tools that write text, so the AI reads the voice first. */
export const READ_FIRST =
  'Before you write, read the voice (`get_site_info` part "profile"; part "brand" is only its tone and say / never say lists) and the "write-post" guide (`get_guide`).';
