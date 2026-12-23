import { Injectable, inject } from "@angular/core";
import { Router } from "@angular/router";
import type { ListType, SiteChange } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { siteLocales } from "../../shared/site-languages";
import { UiDialog } from "../../shared/ui/dialog";
import { ListsStore } from "../lists/lists.store";
import { EditStore } from "./edit.store";
import { newBlockId } from "./new-id";
import { newListTexts, newSection } from "./new-section.logic";
import { PartEditStore } from "./part-edit.store";
import { NEW_LIST, type PickedSection, SectionPicker, type SectionPickerData } from "./section-picker";
import type { NewSection, SectionSource } from "./section-source";

/** Adding and replacing sections through the picker; each is one change, so one step of Undo (31.12). */
@Injectable()
export class SectionActions {
  private readonly edit = inject(EditStore);
  private readonly part = inject(PartEditStore);
  private readonly lists = inject(ListsStore);
  private readonly dialog = inject(UiDialog);
  private readonly router = inject(Router);
  /** The editor shows the part with this address (null = nothing chosen); it sets this. */
  choose: (address: string | null) => void = () => undefined;

  /** "+ Add section" after the section `after` ("" = the top of the page). */
  async add(after: string): Promise<void> {
    const picked = await this.pick("Add a section");
    if (!picked) return;
    // Only now: a missing front page is made for a section, never for a cancelled choice.
    const page = await this.edit.pageForSections();
    if (!page) return;
    const { id, changes, section } = this.made(picked);
    const add: SiteChange = { op: "add_section", page, ...section, after: after || null };
    // Nothing may be chosen yet: the page is changed as the preview saw it.
    const key = `page:${page}`;
    const rev = this.edit.preview()?.seen[key];
    if (await this.part.save([...changes, add], rev ? { key, rev, data: null } : undefined)) {
      this.choose(`s:${id}`);
    }
  }

  async replace(section: SectionSource): Promise<void> {
    const picked = await this.pick("Choose another section");
    if (!picked) return;
    const { id, changes, section: next } = this.made(picked);
    await this.saveAndChoose([...changes, ...section.replace(next)], id);
  }

  async copy(section: SectionSource): Promise<void> {
    const id = newBlockId();
    await this.saveAndChoose(section.copy(id), id);
  }

  /** A new list with a name of its own, chosen for the section; then the list opens, asking for its name first. */
  async newList(section: SectionSource, type: ListType): Promise<boolean> {
    const list = newBlockId();
    if (!(await this.part.save([this.listChange(list, type), ...section.setList(list)]))) return false;
    await this.lists.load().catch(() => undefined);
    void this.router.navigate(["/lists"], { queryParams: { list, name: 1 } });
    return true;
  }

  private async pick(title: string): Promise<PickedSection | undefined> {
    if (!this.lists.lists()) await this.lists.load().catch(() => undefined);
    const data: SectionPickerData = { title, lists: this.lists.lists() ?? [], locale: this.edit.locale() };
    return firstValueFrom(this.dialog.open<PickedSection>(SectionPicker, data).closed);
  }

  /** The new section's id, the list it shows, and a new list first when one was asked for. */
  private made(picked: PickedSection): { id: string; changes: SiteChange[]; section: NewSection } {
    const id = newBlockId();
    const type = picked.kind.list;
    const list = picked.list === NEW_LIST && type ? newBlockId() : picked.list;
    const changes = list && list !== picked.list && type ? [this.listChange(list, type)] : [];
    return { id, changes, section: newSection(id, picked.kind.type, siteLocales(), list) };
  }

  private listChange(id: string, type: ListType): SiteChange {
    const texts = newListTexts(type, siteLocales(), this.lists.lists() ?? []);
    return { op: "add_list", id, type, texts };
  }

  private async saveAndChoose(changes: SiteChange[], id: string): Promise<void> {
    if (await this.part.save(changes)) this.choose(`s:${id}`);
  }
}
