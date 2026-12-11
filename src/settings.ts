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

		new Setting(el).setName("Anki-Verbindung").setHeading();
		new Setting(el)
			.setName("AnkiConnect-Adresse")
			.setDesc("Anki muss laufen, das AnkiConnect-Add-on (Code 2055492159) ist installiert. Eine CORS-Konfiguration ist nicht nötig.")
			.addText((t) => t.setValue(s.ankiUrl).onChange(async (v) => { s.ankiUrl = v.trim() || "http://127.0.0.1:8765"; await save(); }))
			.addButton((b) =>
				b.setButtonText("Testen").onClick(async () => {
					try {
						const v = await this.plugin.anki().version();
						const d = await this.plugin.anki().deckNames();
						new Notice(`Verbunden · AnkiConnect v${v} · ${d.length} Decks`);
					} catch (e) {
						new Notice((e as Error).message, 8000);
					}
				})
			);
		new Setting(el).setName("API-Schlüssel").setDesc("Nur falls in AnkiConnect ein apiKey gesetzt ist.")
			.addText((t) => { t.inputEl.type = "password"; t.setValue(s.apiKey).onChange(async (v) => { s.apiKey = v; await save(); }); });

		new Setting(el).setName("Karten").setHeading();
		new Setting(el).setName("Notiztyp für Textkarten").setDesc("Wird automatisch angelegt, falls er fehlt (Felder: Front, Back, Source, OKey).")
			.addText((t) => t.setValue(s.textModelName).onChange(async (v) => { s.textModelName = v.trim() || "Obsidian Card"; await save(); }));
		const sample = el.createDiv("n2a-design-sample");
		new Setting(el)
			.setName("Kartendesign")
			.setDesc("Gilt für alle Textkarten (der Notiztyp teilt sich ein Design); Wechsel ändert auch bereits exportierte Karten sofort.")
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
		new Setting(el).setName("Kartendesign erneut in Anki anwenden").setDesc("Schreibt das gewählte Design (CSS + Vorlagen) in den vorhandenen Notiztyp, z. B. nach einem Plugin-Update.")
			.addButton((b) => b.setButtonText("Aktualisieren").onClick(() => this.plugin.updateDesign()));
		new Setting(el).setName("Notiztyp für Bildverdeckung").setDesc("Wird sonst automatisch erkannt – auch bei lokalisierten Anki-Oberflächen.")
			.addText((t) => t.setValue(s.ioModelName).onChange(async (v) => { s.ioModelName = v.trim() || "Image Occlusion"; await save(); }));
		new Setting(el).setName("Notiztitel als oberste Ebene anzeigen").setDesc("Vorderseite zeigt „Notiz › Überschrift › …“.")
			.addToggle((t) => t.setValue(s.includeNoteTitle).onChange(async (v) => { s.includeNoteTitle = v; await save(); }));
		new Setting(el).setName("Doppelpunkt am Überschriftsende entfernen").setDesc("„Endlich:“ wird zu „Endlich“.")
			.addToggle((t) => t.setValue(s.stripTrailingColon).onChange(async (v) => { s.stripTrailingColon = v; await save(); }));
		new Setting(el).setName("Oberthemen als Übersichtskarte").setDesc("Überschriften ohne eigenen Inhalt werden zur Karte; die Rückseite listet ihre Unterthemen.")
			.addToggle((t) => t.setValue(s.parentOverview).onChange(async (v) => { s.parentOverview = v; await save(); }));
		new Setting(el).setName("Fettgedrucktes als Hinweis auf der Vorderseite").setDesc("Fette Wörter der Stichpunkte erscheinen in Klammern hinter der Überschrift.")
			.addToggle((t) => t.setValue(s.boldHints).onChange(async (v) => { s.boldHints = v; await save(); }));
		new Setting(el).setName("Maximale Anzahl Hinweise")
			.addSlider((sl) => sl.setLimits(1, 12, 1).setValue(s.maxHints).setDynamicTooltip().onChange(async (v) => { s.maxHints = v; await save(); }));
		new Setting(el).setName("Anki-Tag-Präfix").setDesc("Karten erhalten den Tag „präfix::Notizname“. Leer = keine Tags. Obsidian-Tags werden ignoriert.")
			.addText((t) => t.setValue(s.tagPrefix).onChange(async (v) => { s.tagPrefix = v.trim(); await save(); }));
		new Setting(el).setName("Link zurück zur Notiz").setDesc("Fügt auf der Kartenrückseite einen obsidian://-Link zur Quelle hinzu.")
			.addToggle((t) => t.setValue(s.backlink).onChange(async (v) => { s.backlink = v; await save(); }));

		new Setting(el).setName("Tabellen").setHeading();
		new Setting(el)
			.setName("Tabellen umwandeln in")
			.setDesc("Zeilenkarten (empfohlen): pro Tabellenzeile eine Lückentext-Notiz; Spaltenköpfe und erste Spalte bleiben sichtbar, pro Karte ist genau eine Zelle verdeckt. „Ganze Tabelle“ lässt sie unzerlegt auf der Überschriftenkarte. Pro Tabelle überschreibbar: <!--anki:table=rows|whole|off-->")
			.addDropdown((d) =>
				d.addOption("rows", "Zeilenkarten (eine Zelle verdeckt)").addOption("whole", "Ganze Tabelle auf der Überschriftenkarte").setValue(s.tableMode).onChange(async (v) => {
					s.tableMode = v as "rows" | "whole";
					await save();
				})
			);
		new Setting(el)
			.setName("Auch rückwärts fragen")
			.setDesc("Zusätzlich eine Karte pro Zeile, die den Schlüsselbegriff (erste Spalte) aus den übrigen Zellen abfragt. Mehr Redundanz, aber auch mehr Wiederholungen. Pro Tabelle: <!--anki:table=rows,reverse-->")
			.addToggle((t) => t.setValue(s.tableReverse).onChange(async (v) => { s.tableReverse = v; await save(); }));
		new Setting(el).setName("Notiztyp für Tabellenzeilen").setDesc("Lückentext-Typ, wird automatisch angelegt (Felder: Text, Header, Source, OKey).")
			.addText((t) => t.setValue(s.tableModelName).onChange(async (v) => { s.tableModelName = v.trim() || "Obsidian Table"; await save(); }));

		new Setting(el).setName("Bildverdeckung").setHeading();
		new Setting(el).setName("Standardmodus: alle verdecken, eine raten").setDesc("Aus = „Eine verdecken, eine raten“.")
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
		const front = composeFront(["Zweipole", "Arten"], "Aktiv", ["Erzeuger", "Quelle"]);
		const body =
			"<ul><li><b>Erzeuger</b>: führt elektrische Energie zu</li>" +
			"<li>Ladungstrennung und <i>Energieabgabe</i><ul><li>aktiv: gibt Energie ab</li><li>passiv: nimmt Energie auf (Akku)</li></ul></li>" +
			"<li>Leistung \\(P = U \\cdot I\\)</li></ul>";
		renderAnkiHtml(card, `${front}<hr><div class="card-body">${body}</div>`, () => null);
	}
}
