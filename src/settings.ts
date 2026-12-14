import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type NoteToAnki from "./main";
import { buildPreviewCss, DESIGNS, type DesignId } from "./anki/design";
import { composeFront } from "./cards/build";
import { renderAnkiHtml } from "./ui/preview";

export class NoteToAnkiSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: NoteToAnki) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl: el } = this;
		el.empty();
		const s = this.plugin.settings;
		const save = () => this.plugin.saveSettings();

		new Setting(el).setName("Anki connection").setHeading();
		new Setting(el)
			.setName("AnkiConnect address")
			.setDesc("Anki must be running with the AnkiConnect add-on (code 2055492159) installed. No CORS configuration is needed.")
			.addText((t) => t.setValue(s.ankiUrl).onChange(async (v) => { s.ankiUrl = v.trim() || "http://127.0.0.1:8765"; await save(); }))
			.addButton((b) =>
				b.setButtonText("Test").onClick(async () => {
					try {
						const v = await this.plugin.anki().version();
						const d = await this.plugin.anki().deckNames();
						new Notice(`Connected · AnkiConnect v${v} · ${d.length} decks`);
					} catch (e) {
						new Notice((e as Error).message, 8000);
					}
				})
			);
		new Setting(el).setName("API key").setDesc("Only needed if an apiKey is set in AnkiConnect.")
			.addText((t) => { t.inputEl.type = "password"; t.setValue(s.apiKey).onChange(async (v) => { s.apiKey = v; await save(); }); });

		new Setting(el).setName("Cards").setHeading();
		new Setting(el).setName("Note type for text cards").setDesc("Created automatically if missing (fields: Front, Back, Source, OKey).")
			.addText((t) => t.setValue(s.textModelName).onChange(async (v) => { s.textModelName = v.trim() || "Obsidian Card"; await save(); }));
		const sample = el.createDiv("n2a-design-sample");
		new Setting(el)
			.setName("Card design")
			.setDesc("Applies to all text and table cards (the note types share one design). Switching also restyles cards you have already exported.")
			.addDropdown((d) => {
				for (const x of DESIGNS) d.addOption(x.id, x.label);
				d.setValue(s.cardDesign).onChange(async (v) => {
					s.cardDesign = v as DesignId;
					await save();
					this.renderSample(sample);
					await this.plugin.updateDesign(true);
				});
			});
		this.renderSample(sample);
		new Setting(el).setName("Re-apply card design in Anki").setDesc("Writes the selected design (CSS + templates) into the existing note types, e.g. after a plugin update.")
			.addButton((b) => b.setButtonText("Update").onClick(() => this.plugin.updateDesign()));
		new Setting(el).setName("Note type for image occlusion").setDesc("Detected automatically otherwise, also on localised Anki UIs.")
			.addText((t) => t.setValue(s.ioModelName).onChange(async (v) => { s.ioModelName = v.trim() || "Image Occlusion"; await save(); }));
		new Setting(el).setName("Show note title as top level").setDesc("The front shows “Note › Heading › …”.")
			.addToggle((t) => t.setValue(s.includeNoteTitle).onChange(async (v) => { s.includeNoteTitle = v; await save(); }));
		new Setting(el).setName("Strip trailing colon from headings").setDesc("“Finite:” becomes “Finite”.")
			.addToggle((t) => t.setValue(s.stripTrailingColon).onChange(async (v) => { s.stripTrailingColon = v; await save(); }));
		new Setting(el).setName("Overview cards for parent headings").setDesc("Headings without own content become a card whose back lists their sub-headings.")
			.addToggle((t) => t.setValue(s.parentOverview).onChange(async (v) => { s.parentOverview = v; await save(); }));
		new Setting(el).setName("Bold text as hint on the front").setDesc("Bold words in the bullets appear in parentheses behind the title.")
			.addToggle((t) => t.setValue(s.boldHints).onChange(async (v) => { s.boldHints = v; await save(); }));
		new Setting(el).setName("Maximum number of hints")
			.addSlider((sl) => sl.setLimits(1, 12, 1).setValue(s.maxHints).setDynamicTooltip().onChange(async (v) => { s.maxHints = v; await save(); }));
		new Setting(el).setName("Anki tag prefix").setDesc("Cards get the tag “prefix::NoteName”. Empty = no tags. Obsidian tags are ignored.")
			.addText((t) => t.setValue(s.tagPrefix).onChange(async (v) => { s.tagPrefix = v.trim(); await save(); }));
		new Setting(el).setName("Link back to the note").setDesc("Adds an obsidian:// link to the source on the back of the card.")
			.addToggle((t) => t.setValue(s.backlink).onChange(async (v) => { s.backlink = v; await save(); }));

		new Setting(el).setName("Tables").setHeading();
		new Setting(el)
			.setName("Convert tables to")
			.setDesc("Row cards (recommended): one cloze note per table row; column headers and the first column stay visible, exactly one cell is hidden per card. “Whole table” keeps it unsplit on the heading card. Override per table: <!--anki:table=rows|whole|off-->")
			.addDropdown((d) =>
				d.addOption("rows", "Row cards (one cell hidden)").addOption("whole", "Whole table on the heading card").setValue(s.tableMode).onChange(async (v) => {
					s.tableMode = v as "rows" | "whole";
					await save();
				})
			);
		new Setting(el)
			.setName("Also ask in reverse")
			.setDesc("Adds one card per row that asks for the key term (first column) from the other cells. More redundancy, but also more reviews. Per table: <!--anki:table=rows,reverse-->")
			.addToggle((t) => t.setValue(s.tableReverse).onChange(async (v) => { s.tableReverse = v; await save(); }));
		new Setting(el).setName("Note type for table rows").setDesc("Cloze type, created automatically (fields: Text, Header, Source, OKey).")
			.addText((t) => t.setValue(s.tableModelName).onChange(async (v) => { s.tableModelName = v.trim() || "Obsidian Table"; await save(); }));

		new Setting(el).setName("Image occlusion").setHeading();
		new Setting(el).setName("Default mode: hide all, guess one").setDesc("Off = “Hide one, guess one”.")
			.addToggle((t) => t.setValue(s.ioHideAllDefault).onChange(async (v) => { s.ioHideAllDefault = v; await save(); }));
	}

	/** Live example card in the chosen design (same CSS as in Anki). */
	private renderSample(host: HTMLElement) {
		host.empty();
		const design = this.plugin.settings.cardDesign;
		host.createEl("style", { text: buildPreviewCss(design) });
		const info = DESIGNS.find((d) => d.id === design);
		host.createDiv({ cls: "n2a-muted", text: info?.description ?? "" });
		const card = host.createDiv("n2a-anki-preview");
		const front = composeFront(["Two-terminal networks", "Types"], "Active", ["source", "energy"]);
		const body =
			"<ul><li><b>source</b>: supplies electrical energy</li>" +
			"<li>Charge separation and <i>energy output</i><ul><li>active: delivers energy</li><li>passive: absorbs energy (battery)</li></ul></li>" +
			"<li>Power \\(P = U \\cdot I\\)</li></ul>";
		renderAnkiHtml(card, `${front}<hr><div class="card-body">${body}</div>`, () => null);
	}
}
