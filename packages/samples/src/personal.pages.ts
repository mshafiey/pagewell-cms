import type { SamplePage } from "@pagewell/core/sandbox";
import { PERSONAL_ABOUT_PAGE } from "./personal.about.js";
import { PERSONAL_BOOKS_PAGE } from "./personal.books.js";
import { PERSONAL_CONTACT_PAGE } from "./personal.contact.js";
import { PERSONAL_HOME_PAGE } from "./personal.home.js";
import { PERSONAL_WALKS_PAGE } from "./personal.walks.js";

// The Sam sample's pages: Home, Walks, Books, About and Contact.
// The notes are a category list.

export const PERSONAL_PAGES: SamplePage[] = [
  PERSONAL_HOME_PAGE,
  PERSONAL_WALKS_PAGE,
  PERSONAL_BOOKS_PAGE,
  PERSONAL_ABOUT_PAGE,
  PERSONAL_CONTACT_PAGE,
];
