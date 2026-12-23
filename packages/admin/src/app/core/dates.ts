const language = () => document.documentElement.lang;

/** A stored time in the words of this admin, in the time zone of this computer. */
export const dateAndTime = (iso: string): string => new Date(iso).toLocaleString(language());

export const dateOnly = (iso: string): string => new Date(iso).toLocaleDateString(language());
