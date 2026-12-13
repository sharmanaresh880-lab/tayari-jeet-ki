import content from "./imported-study-content.json";
import additionalContent from "./additional-imported-study-content.json";
import type { StudyMaterial } from "./study-materials";
import handbook from "@/assets/study/cobot-software-handbook.pptx.asset.json";
import modbus from "@/assets/study/modbus-server-data.pptx.asset.json";
import student from "@/assets/study/ur-student-guide.pptx.asset.json";
import core from "@/assets/study/ur-core-training.pptx.asset.json";
import archive from "@/assets/study/assessment-questions.zip.asset.json";
import amr from "@/assets/study/amr-assessment-rasf.pdf.asset.json";
import cobot from "@/assets/study/cobot-assessment-rasf.pdf.asset.json";
import robot from "@/assets/study/robot-assessment-rasf.pdf.asset.json";
import handbookCover from "@/assets/study/cobot-handbook-preview.jpg.asset.json";
import modbusCover from "@/assets/study/modbus-preview.jpg.asset.json";
import studentCover from "@/assets/study/student-guide-preview.jpg.asset.json";
import coreCover from "@/assets/study/core-training-preview.jpg.asset.json";
import amrPage from "@/assets/study/amr-assessment-1-preview.jpg.asset.json";
import cobotPage1 from "@/assets/study/cobot-assessment-1-preview.jpg.asset.json";
import cobotPage2 from "@/assets/study/cobot-assessment-2-preview.jpg.asset.json";
import robotPage1 from "@/assets/study/robot-assessment-1-preview.jpg.asset.json";
import robotPage2 from "@/assets/study/robot-assessment-2-preview.jpg.asset.json";
import rapidKernel from "@/assets/study/rapid-kernel.pdf.asset.json";
import rapidReference from "@/assets/study/rapid-reference.pdf.asset.json";
import omniCore from "@/assets/study/omnicore-e10.pptx.asset.json";
import arcWare from "@/assets/study/arcware-omnicore.pptx.asset.json";
import printing from "@/assets/study/3d-printing.pdf.asset.json";
import welding from "@/assets/study/basic-arc-welding.pdf.asset.json";
import irc5 from "@/assets/study/irc5-programming.pptx.asset.json";
import rapidKernelCover from "@/assets/study/rapid-kernel-preview.jpg.asset.json";
import rapidReferenceCover from "@/assets/study/rapid-reference-preview.jpg.asset.json";
import omniCoreCover from "@/assets/study/omnicore-e10-preview.jpg.asset.json";
import arcWareCover from "@/assets/study/arcware-omnicore-preview.jpg.asset.json";
import printingCover from "@/assets/study/3d-printing-preview.jpg.asset.json";
import weldingCover from "@/assets/study/basic-arc-welding-preview.jpg.asset.json";
import irc5Cover from "@/assets/study/irc5-programming-preview.jpg.asset.json";

type ImportDefinition = {
  key: string; title: string; subject: string; type: string; filename: string;
  asset: { url: string }; tags: string[]; description: string; preview?: string; pageImages?: string[];
};

const definitions: ImportDefinition[] = [
  { key: "rapid-kernel", title: "RAPID Kernel — RobotWare 7", subject: "Robotics in Manufacturing", type: "PDF", filename: "3HAC065039_TRM_RAPID_Kernel_RW_7-en.pdf", asset: rapidKernel, preview: rapidKernelCover.url, tags: ["ABB", "RAPID", "Kernel", "3HAC065039"], description: "RAPID kernel technical reference: language syntax, data declarations, expressions, statements, routines and error recovery." },
  { key: "rapid-reference", title: "RAPID Instructions, Functions & Data Types — RobotWare 7", subject: "Robotics in Manufacturing", type: "PDF", filename: "Technical_reference_manual_Rapid_RW_7_3HAC065038_-en.pdf", asset: rapidReference, preview: rapidReferenceCover.url, tags: ["ABB", "RAPID", "Instructions", "3HAC065038"], description: "Complete RAPID technical reference for instructions, functions and data types, including syntax, arguments and examples." },
  { key: "omnicore", title: "OmniCore E10 — Product Manual", subject: "Robotics in Manufacturing", type: "PPTX", filename: "3HAC079399_PM_OmniCore_E10-en.pptx", asset: omniCore, preview: omniCoreCover.url, tags: ["ABB", "OmniCore E10", "Controller", "3HAC079399"], description: "OmniCore E10 controller manual covering safety, installation, commissioning, maintenance, repair and troubleshooting." },
  { key: "arcware", title: "ArcWare for OmniCore — Application Manual", subject: "Advanced Welding Techniques", type: "PPTX", filename: "AM_ArcWare_for_OmniCore_3HAC084370_-en.pptx", asset: arcWare, preview: arcWareCover.url, tags: ["ABB", "ArcWare", "OmniCore", "3HAC084370"], description: "ArcWare application reference covering installation, system parameters, arc-welding programming and weld error recovery." },
  { key: "3d-printing", title: "3D Printing — Application Manual", subject: "Additive Manufacturing", type: "PDF", filename: "Application_manual_3D_Printing_3HAC073941-001_en_X.pdf", asset: printing, preview: printingCover.url, tags: ["ABB", "3D Printing", "PowerPac", "3HAC073941"], description: "3D Printing PowerPac manual: installation, user interface, workflow, advanced printing features, RAPID modules and production." },
  { key: "arc-welding", title: "BASIC — ARC WELDING", subject: "Advanced Welding Techniques", type: "PDF", filename: "BASIC_-_ARC_WELDING.pdf", asset: welding, preview: weldingCover.url, tags: ["ABB", "Arc Welding", "IRC5", "MIG"], description: "Basic arc-welding programming with the IRC5 controller: robot setup, safety, TCP, work objects and welding fundamentals." },
  { key: "irc5", title: "ABB Manual — Programming IRC 5", subject: "Robotics in Manufacturing", type: "PPTX", filename: "ABB_Manual_-_Programming_IRC_5.pptx", asset: irc5, preview: irc5Cover.url, tags: ["ABB", "IRC5", "RAPID", "Programming"], description: "IRC5 programming presentation: FlexPendant, jogging, coordinates, RAPID motion, I/O, backup, calibration and event logs." },
  { key: "cobot-handbook", title: "Cobot e-Series Software Handbook", subject: "Robotics in Manufacturing", type: "PPTX", filename: "cobot_e-Series_Software_Handbook_manual_co.pptx", asset: handbook, preview: handbookCover.url, tags: ["Universal Robots", "PolyScope 5", "e-Series", "Safety"], description: "PolyScope 5 software handbook: robot setup, programming, safety configuration, installation and I/O." },
  { key: "modbus", title: "ModBus Server Data 1", subject: "Industrial IoT", type: "PPTX", filename: "ModBus_Server_Data_1.pptx", asset: modbus, preview: modbusCover.url, tags: ["Modbus", "Registers", "Coils", "I/O"], description: "Universal Robots server register and coil address reference, including version availability and read/write access." },
  { key: "student-guide", title: "UR Student Guide", subject: "Robotics in Manufacturing", type: "PPTX", filename: "UR_student_guide.pptx", asset: student, preview: studentCover.url, tags: ["Universal Robots", "Academy", "Student", "Lab Activities"], description: "Education program guide covering class registration, modules, lab activities, quizzes and the final exam." },
  { key: "core-training", title: "URGuide — Core Training Reference Guide", subject: "Robotics in Manufacturing", type: "PPTX", filename: "URGuide.pptx", asset: core, preview: coreCover.url, tags: ["Universal Robots", "TCP", "Payload", "Pick & Place"], description: "Core training reference for PolyScope, motion commands, TCP, payload, safety, program flow and applications." },
  { key: "amr-assessment", title: "AMR Assessment — RASF", subject: "Robotics in Manufacturing", type: "PDF", filename: "AMR_Assessment_RASF.pdf", asset: amr, preview: amrPage.url, pageImages: [amrPage.url], tags: ["Assessment", "AMR", "MiR250", "10 Questions"], description: "Autonomous Mobile Robot assessment: 10 multiple-choice questions; 10 minutes. No answer key supplied." },
  { key: "cobot-assessment", title: "Cobot Assessment — RASF", subject: "Robotics in Manufacturing", type: "PDF", filename: "Cobot_Assessment_RASF.pdf", asset: cobot, preview: cobotPage1.url, pageImages: [cobotPage1.url, cobotPage2.url], tags: ["Assessment", "Cobot", "Universal Robots", "20 Questions"], description: "Collaborative Robot assessment: 20 multiple-choice questions; 20 minutes. No answer key supplied." },
  { key: "robot-assessment", title: "Robot Assessment — RASF", subject: "Robotics in Manufacturing", type: "PDF", filename: "Robot_Assessment_RASF.pdf", asset: robot, preview: robotPage1.url, pageImages: [robotPage1.url, robotPage2.url], tags: ["Assessment", "ABB", "RAPID", "20 Questions"], description: "Articulated Industrial Robot assessment: 20 multiple-choice questions; 20 minutes. No answer key supplied." },
];

export const importedStudyMaterials: StudyMaterial[] = definitions.map((definition) => {
  const extracted = [...content, ...additionalContent].find((item) => item.key === definition.key);
  if (!extracted) throw new Error(`Missing extracted material: ${definition.key}`);
  return {
    id: `uploaded-${definition.key}`,
    title: definition.title,
    subject: definition.subject,
    type: definition.type,
    author: "Uploaded study material",
    pages: extracted.pages,
    tags: definition.tags,
    description: definition.description,
    originalFile: { url: definition.asset.url, filename: definition.filename },
    ...(definition.preview ? { previewUrl: definition.preview } : {}),
    sections: extracted.sections.map((section, index) => ({ ...section, ...(definition.pageImages?.[index] ? { imageUrl: definition.pageImages[index] } : {}) })),
    content: extracted.sections.map((section) => `${section.title}\n${section.content}`).join("\n\n"),
  };
});

importedStudyMaterials.push({
  id: "uploaded-assessment-archive", title: "Assessment Questions for Print", subject: "Robotics in Manufacturing", type: "ZIP", author: "Uploaded study material", pages: 5,
  tags: ["Assessment", "AMR", "Cobot", "ABB", "Print"],
  description: "Original archive containing the AMR, Cobot and Articulated Industrial Robot assessment PDFs.",
  originalFile: { url: archive.url, filename: "Assessment_questions_for_print.zip" },
  content: "Assessment Questions for Print\n\nCONTENTS\nAMR_Assessment_RASF.pdf — 10 questions, 10 minutes, 1 page\nCobot_Assessment_RASF.pdf — 20 questions, 20 minutes, 2 pages\nRobot_Assessment_RASF.pdf — 20 questions, 20 minutes, 2 pages\n\nThe three PDFs are also listed individually in the study library. No answer keys were supplied in the archive.",
});