// 지표 사전(content/glossary, analysis 담당)에 풀이가 있으면 툴팁에 넣고, 없으면 한국어 이름만 보여준다.
import { listGlossaryEntries } from "@/lib/db/queries/glossary";
import { TermTooltip } from "./TermTooltip";

/** 지표 사전 내용을 찾아 툴팁에 넣는 서버 컴포넌트 */
export async function Term({ termKey, children }: { termKey: string; children?: React.ReactNode }) {
  const entries = await listGlossaryEntries();
  const entry = entries.find((e) => e.key === termKey);
  return (
    <TermTooltip termKey={termKey} short={entry?.short}>
      {children}
    </TermTooltip>
  );
}
