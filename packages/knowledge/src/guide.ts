/** A text the AI reads on demand: the intro, a guide, a skill or a site pack. */
export interface Guide {
  /** Lowercase letters and hyphens, at most 40 characters (the `get_guide` input). */
  id: string;
  title: string;
  /** One line: when the AI should read it. */
  when: string;
  /** Markdown. */
  text: string;
}
