import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  effect,
  inject,
  input,
  type OnDestroy,
  output,
  signal,
  ViewEncapsulation,
  viewChild,
} from "@angular/core";
import type { RichTextDoc } from "@pagewell/schemas";
import { type ChainedCommands, Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { Icon, type IconName } from "../../shared/ui/icon";
import { MediaPicker } from "../media/media-picker";
import { editorExtensions, PARTS, type Part } from "./rich-text-parts";
import { sanitizeDoc } from "./sanitize-doc";

interface Command {
  label: string;
  icon: IconName;
  run: (c: ChainedCommands) => ChainedCommands;
  /** Name for `editor.isActive`; toggles show a pressed state. */
  active?: [string, Record<string, unknown>?];
}

const LINK_ASK = "Address of the link. Leave it empty to remove the link.";

/** Asks for the address; one without a scheme is a web address. The schema of posts refuses unsafe ones. */
function askLink(chain: ChainedCommands): ChainedCommands {
  const typed = window.prompt(LINK_ASK, "https://")?.trim();
  if (typed === undefined) return chain;
  const isEmpty = typed === "" || typed === "https://";
  if (isEmpty) return chain.extendMarkRange("link").unsetLink();
  const href = /^[a-z][a-z\d+.-]*:|^[/#]/i.test(typed) ? typed : `https://${typed}`;
  return /^(https?|mailto|tel):|^[/#]/i.test(href) ? chain.extendMarkRange("link").setLink({ href }) : chain;
}

const COMMANDS: Command[] = [
  { label: "Bold", icon: "bold", run: (c) => c.toggleBold(), active: ["bold"] },
  { label: "Italic", icon: "italic", run: (c) => c.toggleItalic(), active: ["italic"] },
  {
    label: "Heading",
    icon: "h2",
    run: (c) => c.toggleHeading({ level: 2 }),
    active: ["heading", { level: 2 }],
  },
  {
    label: "Subheading",
    icon: "h3",
    run: (c) => c.toggleHeading({ level: 3 }),
    active: ["heading", { level: 3 }],
  },
  { label: "Link", icon: "external", run: askLink, active: ["link"] },
  { label: "Bullet list", icon: "list", run: (c) => c.toggleBulletList(), active: ["bulletList"] },
  { label: "Numbered list", icon: "olist", run: (c) => c.toggleOrderedList(), active: ["orderedList"] },
  { label: "Quote", icon: "quote", run: (c) => c.toggleBlockquote(), active: ["blockquote"] },
  {
    label: "Code",
    icon: "lines",
    run: (c) => c.toggleCodeBlock(),
    active: ["codeBlock"],
  },
  { label: "Undo", icon: "undo", run: (c) => c.undo() },
  { label: "Redo", icon: "redo", run: (c) => c.redo() },
];

/** Bar position: just above the bottom tabs on a phone, sticky at the top of the column on a computer. */
const BAR =
  "fixed inset-x-0 bottom-[var(--pw-tabbar-h)] z-20 flex gap-1 overflow-x-auto border-t border-border bg-surface/95 px-3 py-1.5 backdrop-blur [scrollbar-width:none] " +
  "lg:sticky lg:top-2 lg:bottom-auto lg:mb-4 lg:flex-wrap lg:rounded-xl lg:border lg:px-2 lg:shadow-sm";

/** Thin wrapper around `@tiptap/core`. Value in/out is TipTap JSON; links are stripped to `href` on every change. */
@Component({
  selector: "pw-rich-text-editor",
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: "block" },
  styles: `
    pw-rich-text-editor .ProseMirror { min-height: 16rem; font-size: 1.0625rem; line-height: 1.75; }
    pw-rich-text-editor .ProseMirror > * + * { margin-block-start: 0.85em; }
    pw-rich-text-editor .ProseMirror h2 { font-size: 1.5rem; font-weight: 700; line-height: 1.3; }
    pw-rich-text-editor .ProseMirror h3 { font-size: 1.25rem; font-weight: 650; line-height: 1.35; }
    pw-rich-text-editor .ProseMirror ul { list-style: disc; padding-inline-start: 1.5rem; }
    pw-rich-text-editor .ProseMirror ol { list-style: decimal; padding-inline-start: 1.5rem; }
    pw-rich-text-editor .ProseMirror blockquote {
      border-inline-start: 3px solid var(--pw-primary); padding-inline-start: 1rem; color: var(--pw-fg-muted);
    }
    pw-rich-text-editor .ProseMirror pre { padding: 0.75rem 1rem; border-radius: 0.5rem; background: var(--pw-hover); font-family: ui-monospace, monospace; font-size: 0.9em; }
    pw-rich-text-editor .pw-part { padding: 0.75rem 1rem; border: 1px solid var(--pw-border); border-radius: 0.75rem; background: var(--pw-surface); }
    pw-rich-text-editor .pw-part-t, pw-rich-text-editor .pw-atom { font-size: 0.8rem; font-weight: 600; color: var(--pw-fg-muted); }
    pw-rich-text-editor .pw-pair { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); padding: 0; border: 0; }
    pw-rich-text-editor .ProseMirror-selectednode { outline: 2px solid var(--pw-primary); }
  `,
  template: `
    <div role="toolbar" aria-label="Formatting" [class]="bar">
      @for (cmd of commands; track cmd.label) {
        <button
          type="button"
          [attr.aria-label]="cmd.label"
          [title]="cmd.label"
          [attr.aria-pressed]="cmd.active ? active(cmd) : null"
          (mousedown)="$event.preventDefault()"
          (click)="run(cmd)"
          class="pw-press grid h-11 min-w-11 shrink-0 place-items-center rounded-lg px-2 text-sm font-semibold text-fg-muted hover:bg-hover aria-pressed:bg-primary-soft aria-pressed:text-primary-soft-fg lg:h-9 lg:min-w-9"
        >
          <pw-icon [name]="cmd.icon" class="size-5" />
        </button>
      }
      <span class="mx-1 w-px shrink-0 self-stretch bg-border" aria-hidden="true"></span>
      @for (part of parts; track part.label) {
        <button
          type="button"
          [attr.aria-label]="'Add ' + part.label"
          [title]="'Add ' + part.label"
          (mousedown)="$event.preventDefault()"
          (click)="add(part)"
          class="pw-press grid h-11 min-w-11 shrink-0 place-items-center rounded-lg px-2 text-sm font-semibold text-fg-muted hover:bg-hover lg:h-9 lg:min-w-9"
        >
          <pw-icon [name]="part.icon" class="size-5" />
        </button>
      }
    </div>
    <div #host dir="auto" class="text-start"></div>
  `,
})
export class RichTextEditor implements OnDestroy {
  readonly value = input.required<RichTextDoc>();
  /** What screen readers call the box (31.24 N2: a section's text is not a post's). */
  readonly label = input("Post body");
  readonly changed = output<RichTextDoc>();
  private readonly host = viewChild.required<ElementRef<HTMLElement>>("host");
  private editor: Editor | null = null;
  /** Bumped on every editor transaction so the pressed states refresh. */
  private readonly tick = signal(0);

  private readonly media = inject(MediaPicker);
  protected readonly commands = COMMANDS;
  protected readonly parts = PARTS;
  protected readonly bar = BAR;

  constructor() {
    effect(() => {
      const doc = this.value();
      const el = this.host().nativeElement;
      if (!this.editor) {
        this.editor = new Editor({
          element: el,
          extensions: editorExtensions(),
          content: doc,
          editorProps: { attributes: { dir: "auto", class: "outline-none", "aria-label": this.label() } },
          onUpdate: ({ editor }) => this.changed.emit(sanitizeDoc(editor.getJSON())),
          onTransaction: () => this.tick.update((n) => n + 1),
        });
      } else if (JSON.stringify(sanitizeDoc(this.editor.getJSON())) !== JSON.stringify(doc)) {
        // Outside the history: "Undo" must never bring back the empty text from before the post was loaded.
        const chain = this.editor.chain().setMeta("addToHistory", false);
        chain.setContent(doc, { emitUpdate: false }).run();
      }
    });
  }

  protected active(cmd: Command): boolean {
    this.tick();
    return cmd.active ? (this.editor?.isActive(...cmd.active) ?? false) : false;
  }

  protected run(cmd: Command): void {
    if (this.editor) cmd.run(this.editor.chain().focus()).run();
  }

  protected async add(part: Part): Promise<void> {
    try {
      const content = await part.make({
        photo: async () => (await this.media.pick())?.id,
        text: (question) => window.prompt(question),
      });
      if (!content || !this.editor) return;
      // Below a selected photo or player, never in its place.
      const { selection } = this.editor.state;
      const chain = this.editor.chain().focus();
      if (selection instanceof NodeSelection) chain.insertContentAt(selection.to, content).run();
      else chain.insertContent(content).run();
    } catch {
      // A closed or failed picker adds nothing.
    }
  }

  ngOnDestroy(): void {
    this.editor?.destroy();
  }
}
