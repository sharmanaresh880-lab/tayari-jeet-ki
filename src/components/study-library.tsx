import { usePortalLanguage } from '@/components/student/portal-language';
import { useMemo, useState } from "react";
import { BookOpen, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { filterStudyMaterials, type StudyMaterial } from "@/lib/study-materials";

export function StudyLibrary({ materials, subjects, onRead }: { materials: StudyMaterial[]; subjects: string[]; onRead: (material: StudyMaterial) => void }) {
  const {t} = usePortalLanguage();
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("All subjects");
  const [format, setFormat] = useState("All formats");
  const filtered = useMemo(() => filterStudyMaterials(materials, search, subject).filter((material) => format === "All formats" || material.type === format), [materials, search, subject, format]);
  return (
    <section className="study-library space-y-5 text-foreground">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold"><BookOpen className="text-primary" /> {t('Study Materials')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{materials.length} {t('materials')} • {subjects.length} {t('subjects')}</p>
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,.7fr)]">
        <label className="flex items-center gap-2 rounded-md border border-input bg-card px-3">
          <Search size={18} className="shrink-0 text-muted-foreground" />
          <input aria-label="Search study materials" placeholder={t("Search topics or keywords")} value={search} onChange={(event) => setSearch(event.target.value)} className="h-11 w-full min-w-0 bg-transparent text-sm outline-none" />
        </label>
        <select aria-label="Filter by subject" value={subject} onChange={(event) => setSubject(event.target.value)} className="h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm">
          {["All subjects", ...subjects].map((item) => <option key={item} value={item}>{t(item)}</option>)}
        </select>
        <select aria-label="Filter by format" value={format} onChange={(event) => setFormat(event.target.value)} className="h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm">
          {["All formats", "Notes", "PPTX", "PDF", "ZIP"].map((item) => <option key={item} value={item}>{t(item)}</option>)}
        </select>
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground">{filtered.length} {t(filtered.length === 1 ? 'material' : 'materials')}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {filtered.map((material) => (
          <article key={material.id} className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-5">
            {material.previewUrl && <img loading="lazy" src={material.previewUrl} alt={`${material.title} cover`} className="mb-4 h-40 w-full rounded-md border border-border bg-background object-contain" />}
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-medium text-primary"><BookOpen size={16} /> {material.type === "Notes" ? "REVISION NOTES" : `${material.type} • ${material.type === "ZIP" ? "3 files" : `${material.pages} ${material.type === "PPTX" ? "slides" : "pages"}`}`}</div>
            <h3 className="break-words text-base font-semibold">{t(material.originalFile ? material.title : material.subject)}</h3>
            {material.originalFile && <p className="mt-1 text-xs text-muted-foreground">{t(material.subject)}</p>}
            <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{t(material.description ?? material.content.split("\n\n")[1]?.replace("OVERVIEW\n", "") ?? "")}</p>
            <div className="my-4 flex flex-wrap gap-2">{material.tags.map((tag) => <span key={tag} className="text-xs text-muted-foreground">#{t(tag)}</span>)}</div>
            <div className="mt-auto flex flex-wrap gap-2">
              <Button onClick={() => onRead(material)}><BookOpen /> {material.originalFile ? "Read material" : "Read notes"}</Button>
            </div>
          </article>
        ))}
      </div>
      {filtered.length === 0 && <div className="py-10 text-center"><p className="font-medium">{t('No matching materials')}</p><Button variant="link" onClick={() => { setSearch(""); setSubject("All subjects"); setFormat("All formats"); }}>{t('Clear filters')}</Button></div>}
    </section>
  );
}