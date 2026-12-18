import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Copy, FileUp, Lock, Play, Route } from 'lucide-react';
import { REQUIREMENT_MAP, REQUIREMENTS, STAGE_KIND_LABELS } from '../engine/requirements';
import { SAMPLE_TEXTS, buildJourneyFromExtraction, extractFromText, refreshGaps } from '../engine/textIntelligence';
import type { ExtractionResult, FindingStatus } from '../engine/textIntelligence';
import type { RequirementId, StageKind } from '../engine/types';
import { useAppState, useDispatch } from '../state/AppContext';
import { Button } from '../components/ui/Button';
import { Badge, Card, Notice, PageHeader } from '../components/ui/Primitives';
import { Checkbox, TextAreaField, TextField } from '../components/ui/Forms';
import { useToast } from '../components/ui/Toast';
import { copyText, readPdfText } from '../lib/download';
import { cx } from '../lib/cx';

export function Intake() {
  const { profile } = useAppState();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [text, setText] = useState('');
  const [sample, setSample] = useState(false);
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [org, setOrg] = useState('');
  const [askAbout, setAskAbout] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [params] = useSearchParams();
  // Guided demo: ?sample=<id> loads a fictional sample; &analyze=1 also runs the extraction.
  useEffect(() => {
    const s = SAMPLE_TEXTS.find((x) => x.id === params.get('sample'));
    if (!s) return;
    setText(s.text);
    setSample(true);
    if (params.get('analyze') === '1') {
      const r = extractFromText(s.text, profile);
      setResult(r);
      setTitle(r.title);
    } else setResult(null);
  }, [params, profile]);

  const analyze = (t = text) => {
    if (t.trim().length < 20) return setError('Paste at least one full sentence of instructions (20+ characters).');
    setError(null);
    const r = extractFromText(t, profile);
    setResult(r);
    setTitle(r.title);
    notify(`Found ${r.findings.length} statements and ${r.missing.length} gaps. Review them below.`, 'info');
  };
  const update = (fn: (r: ExtractionResult) => void) => {
    if (!result) return;
    const copy: ExtractionResult = structuredClone(result);
    fn(copy);
    setResult(refreshGaps(copy, profile));
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setLoading(true);
    try {
      const t = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf') ? await readPdfText(f) : await f.text();
      if (!t.trim()) throw new Error('No readable text found (scanned PDFs are not supported).');
      setText(t.slice(0, 20000));
      setSample(false);
      notify(`Read text from ${f.name}.`, 'info');
    } catch (e) {
      notify(`Could not read the file: ${e instanceof Error ? e.message : 'unknown error'}`, 'error');
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const build = () => {
    if (!result) return;
    const j = buildJourneyFromExtraction(result, { title, organization: org, profile, addAskAbout: askAbout, isSample: sample });
    dispatch({ type: 'SAVE_JOURNEY', journey: j, activate: true });
    notify('Journey built from your instructions and analyzed.');
    navigate('/barriers');
  };

  return (
    <>
      <PageHeader
        title="Analyze appointment instructions"
        subtitle="Paste an invitation, exam notice or service description. AccessPath extracts stated accessibility conditions, flags what is missing, and builds a journey you review before analysis."
      />
      <Notice tone="ok" icon={Lock} className="mb-4">Text is analyzed in your browser with transparent pattern rules. Nothing is uploaded. Missing information is never treated as accessible.</Notice>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="1. Instructions" actions={<><input ref={fileRef} type="file" accept=".txt,.pdf,text/plain,application/pdf" className="sr-only" id="intake-file" aria-label="Upload TXT or PDF file" tabIndex={-1} onChange={(e) => onFile(e.target.files?.[0])} /><Button size="sm" icon={FileUp} onClick={() => fileRef.current?.click()} disabled={loading}>{loading ? 'Reading…' : 'Upload TXT or PDF'}</Button></>}>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-ink-2">
            <span>Fictional samples:</span>
            {SAMPLE_TEXTS.map((s) => (
              <Button key={s.id} size="sm" variant="ghost" onClick={() => { setText(s.text); setSample(true); setResult(null); }}>{s.label}</Button>
            ))}
          </div>
          {!result ? (
            <TextAreaField label="Pasted instructions" rows={14} value={text} error={error} onChange={(e) => { setText(e.target.value); setSample(false); }} placeholder="Paste the text of your appointment letter, exam notice or event invitation…" />
          ) : (
            <div>
              <p className="mb-1 text-xs font-medium text-ink-2">Source text — highlighted sentences contain findings</p>
              <div className="max-h-[440px] overflow-y-auto rounded-md border border-line p-3 text-sm leading-6">
                {result.sentences.map((s) => {
                  const has = result.findings.some((f) => f.sentenceIndex === s.index && f.include) || result.numbers.some((n) => n.sentenceIndex === s.index);
                  return (
                    <span key={s.index} id={`sent-${s.index}`} className={cx('mr-1 rounded px-0.5', has && 'bg-warn-bg', focus === s.index && 'outline-2 outline-brand')}>
                      <span className="text-xs text-muted">[{s.index + 1}]</span> {s.text}{' '}
                    </span>
                  );
                })}
              </div>
              <Button className="mt-2" size="sm" onClick={() => setResult(null)}>Edit text</Button>
            </div>
          )}
          {!result && <Button className="mt-3" variant="primary" icon={Play} onClick={() => analyze()}>Analyze text</Button>}
        </Card>

        {result && (
          <Card title="2. Review extracted findings" description={`${result.stats.sentences} sentences · ${result.findings.length} findings · ${result.numbers.length} numbers. Correct anything that is wrong.`}>
            <ul className="space-y-2">
              {result.findings.map((f, i) => (
                <li key={f.id} className={cx('rounded-md border border-line p-2.5 text-sm', !f.include && 'opacity-60')}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{REQUIREMENT_MAP[f.requirementId].label}</span>
                    {f.kind === 'accommodation' ? <Badge tone="info">Alternative · {f.availability === 'on_request' ? 'on request' : 'available'}</Badge> : <Badge tone={f.status === 'confirmed' ? 'ok' : f.status === 'unavailable' ? 'crit' : 'warn'}>{f.status}</Badge>}
                    {f.confidence === 'inferred' && <Badge>inferred</Badge>}
                  </div>
                  <button type="button" className="mt-1 text-left text-xs text-ink-2 hover:text-brand" onClick={() => { setFocus(f.sentenceIndex); document.getElementById(`sent-${f.sentenceIndex}`)?.scrollIntoView({ block: 'nearest' }); }}>
                    Sentence {f.sentenceIndex + 1}: “{f.matched}” — rule: {f.rule}
                  </button>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1fr)]">
                    <label className="text-xs text-ink-2">Status
                      <select className="ap-control ap-control-sm mt-0.5" value={f.status} disabled={f.kind === 'accommodation'} onChange={(e) => update((r) => { r.findings[i].status = e.target.value as FindingStatus; })}>
                        <option value="confirmed">Confirmed</option><option value="unavailable">Unavailable</option><option value="unknown">Unknown</option>
                      </select>
                    </label>
                    <label className="text-xs text-ink-2">Stage
                      <select className="ap-control ap-control-sm mt-0.5" value={f.stageKind} onChange={(e) => update((r) => { r.findings[i].stageKind = e.target.value as StageKind; if (!r.stages.some((s) => s.kind === e.target.value)) r.stages.push({ kind: e.target.value as StageKind, name: STAGE_KIND_LABELS[e.target.value as StageKind], mentioned: true, sentenceIndexes: [], include: true }); })}>
                        {Object.entries(STAGE_KIND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </label>
                    <label className="text-xs text-ink-2">Requirement
                      <select className="ap-control ap-control-sm mt-0.5" value={f.requirementId} onChange={(e) => update((r) => { r.findings[i].requirementId = e.target.value as RequirementId; })}>
                        {REQUIREMENTS.filter((r) => !r.numeric).map((r) => <option key={r.id} value={r.id}>{r.shortLabel}</option>)}
                      </select>
                    </label>
                  </div>
                  <Checkbox className="mt-2" label="Include this finding" checked={f.include} onChange={(v) => update((r) => { r.findings[i].include = v; })} />
                </li>
              ))}
              {result.numbers.map((n) => <li key={n.id} className="rounded-md border border-line p-2.5 text-sm"><span className="font-medium">{n.kind === 'wait' ? 'Waiting time' : 'Walking distance'}: {n.value} {n.kind === 'wait' ? 'min' : 'm'}</span>{n.estimated && <Badge className="ml-2">estimated</Badge>}<span className="block text-xs text-ink-2">Sentence {n.sentenceIndex + 1}: “{n.matched}”</span></li>)}
              {result.findings.length === 0 && <li className="text-sm text-ink-2">No accessibility statements were recognized. Everything will be treated as unknown.</li>}
            </ul>
          </Card>
        )}
      </div>

      {result && (
        <div className="mt-4 grid gap-4 xl:grid-cols-2">
          <Card title="Missing information" description="Your requirements that the text does not mention. They stay unknown.">
            {result.missing.length ? <ul className="flex flex-wrap gap-1.5">{result.missing.map((m) => <li key={m.requirementId}><Badge tone={m.importance === 'essential' ? 'warn' : 'neutral'}>{REQUIREMENT_MAP[m.requirementId].label} ({m.importance})</Badge></li>)}</ul> : <p className="text-sm text-ink-2">Every selected requirement is mentioned.</p>}
            <h3 className="mt-4 mb-1 text-sm font-semibold text-ink">Questions to ask the provider</h3>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-2">{result.questions.map((q) => <li key={q}>{q}</li>)}</ol>
            {result.questions.length > 0 && <Button className="mt-2" size="sm" icon={Copy} onClick={async () => notify((await copyText(result.questions.map((q, i) => `${i + 1}. ${q}`).join('\n'))) ? 'Questions copied.' : 'Copy failed.', 'success')}>Copy questions</Button>}
            {result.contacts.length > 0 && <p className="mt-3 text-xs text-ink-2">Contacts and deadlines found: {result.contacts.map((c) => `${c.kind}: ${c.value}`).join(' · ')}</p>}
          </Card>
          <Card title="3. Build the journey">
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField label="Journey title" value={title} onChange={(e) => setTitle(e.target.value)} />
              <TextField label="Service provider" value={org} onChange={(e) => setOrg(e.target.value)} placeholder="e.g. Examinations Office" />
            </div>
            <fieldset className="mt-3">
              <legend className="mb-1 text-xs font-medium text-ink-2">Suggested stages</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-1">{result.stages.map((s, i) => <Checkbox key={s.kind} label={`${s.name}${s.mentioned ? '' : ' (not mentioned)'}`} checked={s.include} onChange={(v) => update((r) => { r.stages[i].include = v; })} />)}</div>
            </fieldset>
            <Checkbox className="mt-3" label="Add 'ask the provider' options for unconfirmed requirements" description="Adds accommodations with unknown availability so you can simulate them. They are never treated as confirmed." checked={askAbout} onChange={setAskAbout} />
            <Button className="mt-4" variant="primary" icon={Route} onClick={build} disabled={!result.stages.some((s) => s.include)}>Build journey and detect barriers</Button>
          </Card>
        </div>
      )}
    </>
  );
}
