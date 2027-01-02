# 0109 Featured posts

- Status: proposed
- Date: 2027-01-02

## Context

An editor wants to mark the important posts and let a page show them, one big or several as a slider. Every kind of site can use this. The
slider shows picked photos or the newest posts, and a plugin section reads posts by newest, category or id: neither can ask for chosen posts.

## Options

1. A reserved tag or category: no new column, but it shows on public pages and depends on a name in each language.
2. A list of picked posts on each section: exact order, but every new story means a change of the page.
3. A mark on the post itself.

## Decision

Option 3: `featured` on a post, for all its languages, off by default.

- It is content of the post, like its category. Who may edit the post may set it; on a live post that needs publish rights, and it is live
  at once. The AI sets it on drafts only, and proposes it for a live post (ADR 0007). The review view names it.
- The slider has `featuredOnly`: the newest featured posts, with or without `fromPosts`. When none is featured, visitors do not see the
  section; the editor's preview keeps it. It never falls back to the newest posts, which nobody chose.
- A plugin section asks with `posts({ featured: true, limit })`: published only, in the page's language, newest first, one read.
- A partial index holds the featured posts only, so a page does not read all posts to find them.

## Consequences

- The order is the publish time. An older post that is marked today comes after newer featured posts.
- The mark has no end date: a person takes it off, or newer featured posts push it out of the section.
- An export file from before this column still imports; its posts are not featured.
