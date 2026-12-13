import { usePortalLanguage } from '@/components/student/portal-language';
import { useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Image } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { StudyMaterial } from "@/lib/study-materials";
import {ReadAloud} from '@/components/student/study-audio';

export function StudyMaterialReader({ material, pageIndex, onPageChange }: { material: StudyMaterial; pageIndex?: number; onPageChange?: (page: number) => void }) {
  const {t} = usePortalLanguage();
  const [localIndex, setLocalIndex] = useState(0);
  const index = pageIndex ?? localIndex;
  const setIndex = (next: number) => { setLocalIndex(next); onPageChange?.(next); };
  const [view, setView] = useState("page");
  const sections = material.sections ?? [];
  const section = sections[index];
  const total = sections.length;
  return (
    <div className="study-library min-w-0 space-y-4 text-foreground">
      <p className="text-sm text-muted-foreground">{t(material.description ?? material.author)}</p>
      {total > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Previous page" title="Previous page" disabled={index === 0} onClick={() => setIndex(index - 1)}><ChevronLeft /></Button>
          <label className="flex items-center gap-2 text-sm">
            {t(material.type === 'PPTX' ? 'Slide' : 'Page')}
            <select aria-label="Select material page" className="h-9 rounded-md border border-input bg-card px-2" value={index} onChange={(event) => setIndex(Number(event.target.value))}>
              {sections.map((item, i) => <option key={i} value={i}>{i + 1}</option>)}
            </select>
            / {total}
          </label>
          <Button variant="outline" size="icon" aria-label="Next page" title="Next page" disabled={index === total - 1} onClick={() => setIndex(index + 1)}><ChevronRight /></Button>
          {section?.imageUrl && <div className="flex gap-1">
            <Button variant={view === "page" ? "secondary" : "outline"} size="sm" onClick={() => setView("page")}><Image /> {t('Page')}</Button>
            <Button variant={view === "text" ? "secondary" : "outline"} size="sm" onClick={() => setView("text")}><FileText /> {t('Text')}</Button>
          </div>}
        </div>
      )}
      <ReadAloud text={section?.content??material.content} languageCode="en" label="Read page aloud"/>
      {section?.imageUrl && view === "page" ? <img className="h-auto w-full rounded-md border border-border" src={section.imageUrl} alt={`${material.title} — ${section.title}`} /> : <pre dir="ltr" lang="en" className="max-w-full whitespace-pre-wrap break-words rounded-md border border-border bg-card p-5 font-sans text-base leading-7 md:p-6">{section?.content ?? material.content}</pre>}
    </div>
  );
}