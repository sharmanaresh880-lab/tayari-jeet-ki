import { test } from "node:test";
import assert from "node:assert/strict";
import { additionalStudyMaterials, filterStudyMaterials } from "./study-materials";
import { importedStudyMaterials } from "./imported-study-materials";

test("search finds notes by a concept inside the material, ignoring case and surrounding spaces", () => {
  const result = filterStudyMaterials(additionalStudyMaterials, "  WINDUP  ", "All subjects");
  assert.deepEqual(result.map((item) => item.subject), ["Process Control Systems"]);
});

test("the four uploaded presentations retain every slide and original PPTX filename", () => {
  const expected = [
    ["cobot_e-Series_Software_Handbook_manual_co.pptx", 249],
    ["ModBus_Server_Data_1.pptx", 8],
    ["UR_student_guide.pptx", 29],
    ["URGuide.pptx", 111],
  ] as const;
  for (const [filename, slides] of expected) {
    const material = importedStudyMaterials.find((item) => item.originalFile?.filename === filename);
    assert.ok(material);
    assert.equal(material.type, "PPTX");
    assert.equal(material.sections?.length, slides);
    assert.equal(material.pages, slides);
    assert.ok(material.originalFile?.url.startsWith("/study/"));
  }
});

test("the assessment archive is downloadable and all three PDFs retain every page", () => {
  const archive = importedStudyMaterials.find((item) => item.type === "ZIP");
  assert.equal(archive?.originalFile?.filename, "Assessment_questions_for_print.zip");
  const pdfs = importedStudyMaterials.filter((item) => item.type === "PDF" && item.tags.includes("Assessment"));
  assert.deepEqual(pdfs.map((item) => item.originalFile?.filename), ["AMR_Assessment_RASF.pdf", "Cobot_Assessment_RASF.pdf", "Robot_Assessment_RASF.pdf"]);
  assert.deepEqual(pdfs.map((item) => item.sections?.length), [1, 2, 2]);
  for (const pdf of pdfs) assert.ok(pdf.sections?.every((section) => section.imageUrl?.startsWith("/study/")));
});

test("uploaded materials are searchable by filename topics and text after slide 50", () => {
  assert.ok(filterStudyMaterials(importedStudyMaterials, "ModBus", "Industrial IoT").some((item) => item.title === "ModBus Server Data 1"));
  const handbook = importedStudyMaterials.find((item) => item.id === "uploaded-cobot-handbook");
  assert.ok(handbook?.content.includes("Software Version: 5.19"));
  assert.ok(filterStudyMaterials(importedStudyMaterials, "Software Version: 5.19", "All subjects").some((item) => item.id === "uploaded-cobot-handbook"));
});

test("subject filtering and search both apply", () => {
  assert.equal(filterStudyMaterials(additionalStudyMaterials, "MQTT", "Industrial IoT").length, 1);
  assert.equal(filterStudyMaterials(additionalStudyMaterials, "MQTT", "Industrial Safety").length, 0);
});

test("the seven additional documents preserve their originals and every page or slide", () => {
  const expected = [
    ["3HAC065039_TRM_RAPID_Kernel_RW_7-en.pdf", 160, "Robotics in Manufacturing"],
    ["Technical_reference_manual_Rapid_RW_7_3HAC065038_-en.pdf", 1790, "Robotics in Manufacturing"],
    ["3HAC079399_PM_OmniCore_E10-en.pptx", 244, "Robotics in Manufacturing"],
    ["AM_ArcWare_for_OmniCore_3HAC084370_-en.pptx", 196, "Advanced Welding Techniques"],
    ["Application_manual_3D_Printing_3HAC073941-001_en_X.pdf", 126, "Additive Manufacturing"],
    ["BASIC_-_ARC_WELDING.pdf", 70, "Advanced Welding Techniques"],
    ["ABB_Manual_-_Programming_IRC_5.pptx", 67, "Robotics in Manufacturing"],
  ] as const;
  for (const [filename, count, subject] of expected) {
    const material = importedStudyMaterials.find((item) => item.originalFile?.filename === filename);
    assert.ok(material, filename);
    assert.equal(material.sections?.length, count);
    assert.equal(material.pages, count);
    assert.equal(material.subject, subject);
    assert.ok(material.originalFile?.url.startsWith("/study/"));
  }
});

test("each added subject has unique material with an example and an answered self-check", () => {
  assert.equal(additionalStudyMaterials.length, 17);
  assert.equal(new Set(additionalStudyMaterials.map((item) => item.id)).size, 17);
  for (const material of additionalStudyMaterials) {
    assert.ok(material.content.includes("WORKED EXAMPLE\n"));
    assert.ok(material.content.includes("SELF-CHECK\n"));
    assert.ok(material.content.includes("ANSWER\n"));
    assert.ok(material.content.length > 900);
  }
});