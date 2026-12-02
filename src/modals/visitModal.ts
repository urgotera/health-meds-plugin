import { App, Modal, Notice, Setting } from "obsidian";
import { DoctorVisit } from "../types";
import { VaultService } from "../storage/vaultService";

export class VisitModal extends Modal {
	vaultService: VaultService;
	existingVisit?: DoctorVisit;
	onSaved: () => void;

	constructor(
		app: App,
		vaultService: VaultService,
		onSaved: () => void,
		existingVisit?: DoctorVisit
	) {
		super(app);
		this.vaultService = vaultService;
		this.onSaved = onSaved;
		this.existingVisit = existingVisit;
	}

	private getTodayDate(): string {
		const now = new Date();
		const yyyy = now.getFullYear();
		const mm = String(now.getMonth() + 1).padStart(2, "0");
		const dd = String(now.getDate()).padStart(2, "0");
		return `${yyyy}-${mm}-${dd}`;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("hm-modal");

		contentEl.createEl("h2", {
			text: this.existingVisit ? "Edit Doctor / Hospital Visit" : "Log Doctor / Hospital Visit",
		});

		const allMeds = this.vaultService.getMedications();

		let date = this.existingVisit?.date ?? this.getTodayDate();
		let doctor = this.existingVisit?.doctor ?? "";
		let facility = this.existingVisit?.facility ?? "";
		let diagnosis = this.existingVisit?.diagnosis ?? "";
		let notesBody = "";

		const selectedMedLinks = new Set<string>(
			this.existingVisit?.medications ?? []
		);

		new Setting(contentEl)
			.setName("Visit date *")
			.addText((text) => {
				text.inputEl.type = "date";
				text.setValue(date).onChange((val) => (date = val));
			});

		new Setting(contentEl)
			.setName("Doctor name *")
			.setDesc("e.g., Dr. Santos")
			.addText((text) =>
				text
					.setPlaceholder("Dr. Santos")
					.setValue(doctor)
					.onChange((val) => (doctor = val.trim()))
			);

		new Setting(contentEl)
			.setName("Hospital / Clinic")
			.setDesc("e.g., St. Luke's Medical Center, QualiMed")
			.addText((text) =>
				text
					.setPlaceholder("Hospital or clinic name")
					.setValue(facility)
					.onChange((val) => (facility = val.trim()))
			);

		new Setting(contentEl)
			.setName("Diagnosis / Reason for visit")
			.setDesc("Summary of findings or consultation purpose")
			.addText((text) =>
				text
					.setPlaceholder("Routine hypertension follow-up")
					.setValue(diagnosis)
					.onChange((val) => (diagnosis = val.trim()))
			);

		// Prescribed Medications Checklist
		const medsSection = contentEl.createDiv({ cls: "hm-modal-section" });
		medsSection.createEl("h4", { text: "Prescribed / Reviewed Medications" });

		if (allMeds.length === 0) {
			medsSection.createEl("p", {
				text: "No medications in your master list yet.",
				cls: "hm-purpose-line",
			});
		} else {
			const checkGrid = medsSection.createDiv({ cls: "hm-check-grid" });
			for (const med of allMeds) {
				const wiki = this.vaultService.toWikiLink(med.filePath);
				const label = checkGrid.createEl("label", { cls: "hm-check-item" });
				const cb = label.createEl("input", { type: "checkbox" });
				cb.checked = selectedMedLinks.has(wiki);
				cb.addEventListener("change", () => {
					if (cb.checked) {
						selectedMedLinks.add(wiki);
					} else {
						selectedMedLinks.delete(wiki);
					}
				});
				const statusSuffix = med.status === "Discontinued" ? " [Discontinued]" : "";
				label.createSpan({
					text: med.brandName
						? `${med.genericName} (${med.brandName})${statusSuffix}`
						: `${med.genericName}${statusSuffix}`,
				});
			}
		}

		if (!this.existingVisit) {
			new Setting(contentEl)
				.setName("Consultation notes (optional)")
				.setDesc("Saved in the note body below frontmatter")
				.addTextArea((area) =>
					area
						.setPlaceholder("Lab orders, vitals, or doctor instructions...")
						.onChange((val) => (notesBody = val))
				);
		}

		// Footer Buttons
		const footer = contentEl.createDiv({ cls: "hm-modal-footer" });
		const cancelBtn = footer.createEl("button", {
			text: "Cancel",
			cls: "hm-btn",
		});
		cancelBtn.addEventListener("click", () => this.close());

		const saveBtn = footer.createEl("button", {
			text: this.existingVisit ? "Save Changes" : "Save Visit",
			cls: "hm-btn mod-cta",
		});
		saveBtn.addEventListener("click", async () => {
			if (!doctor && !facility) {
				new Notice("Please enter a doctor or hospital/clinic name.");
				return;
			}

			await this.vaultService.saveVisit(
				{
					date: date || this.getTodayDate(),
					doctor,
					facility,
					diagnosis,
					medications: Array.from(selectedMedLinks),
				},
				this.existingVisit?.filePath,
				notesBody
			);

			new Notice(
				this.existingVisit
					? "Updated visit record"
					: `Saved visit${doctor ? ` with ${doctor}` : ""}`
			);
			this.close();
			this.onSaved();
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
