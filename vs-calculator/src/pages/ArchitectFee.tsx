import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import DiscoverySessionCard from '@/components/estimator/DiscoverySessionCard';
import { Check, Download, MessageCircle, Info, Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { useFeeSchedule, feeQuote, packageRate, qualityFactor, paymentStages } from '@/utils/feeSchedule';

// Architect's fee calculator: the studio's own package pricing (per sq.ft of built-up
// area), the same schedule client quotes use. Rates come from the admin (Settings,
// Design fee schedule) via useFeeSchedule, with bundled defaults as the fallback.

const WHATSAPP_NUMBER = '917411324448';
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export default function ArchitectFee() {
  const schedule = useFeeSchedule();
  const [area, setArea] = useState(2500);
  const [rate, setRate] = useState(2000);
  const [parts, setParts] = useState<Set<string>>(() => new Set(['plan', 'elev', 'permit', 'str', 'gfc']));
  const [visits, setVisits] = useState(6);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [sendError, setSendError] = useState('');
  const [startedAt] = useState(() => Date.now());
  const [place, setPlace] = useState('');
  const [floors, setFloors] = useState('G+1');
  const contentRef = useRef<HTMLDivElement>(null);

  const q = useMemo(() => feeQuote(schedule, area, rate, parts, visits), [schedule, area, rate, parts, visits]);
  const stages = useMemo(() => paymentStages(schedule, q), [schedule, q]);
  const factor = qualityFactor(schedule, rate);
  const highEndPct = Math.round((schedule.highEnd.factor - 1) * 100);

  const pickPackage = (ids: string[]) => setParts(new Set(ids));
  const togglePart = (id: string) => {
    const next = new Set(parts);
    next.has(id) ? next.delete(id) : next.add(id);
    setParts(next);
  };

  const summary = [
    `Hi! I'd like a formal design-fee quote.`,
    ...(name.trim() ? [`Name: ${name.trim()}`] : []),
    ...(place.trim() ? [`Site location: ${place.trim()}`] : []),
    `Floors: ${floors}`,
    `Built-up area: ${area.toLocaleString('en-IN')} sq.ft, construction at about ${inr(rate)}/sq.ft`,
    q.pkg ? `Package: ${q.pkg.name}` : `My own mix of parts`,
    ...q.lines.map((l) => `- ${l.part.name}: ${inr(l.amount)}`),
    q.visitsIncluded ? '- Site visits: included in project management' : visits ? `- ${visits} site visits: ${inr(q.visits)}` : '- No site visits',
    `Estimated total ${inr(q.subtotal)} + GST ${inr(q.gst)} = ${inr(q.total)}`,
  ].join('\n');

  const sendQuoteRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError('');
    if (!name.trim()) return setSendError('Please add your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setSendError('Please add a valid email address.');
    setSending(true);
    try {
      const brief = `Fee calculator: ${area.toLocaleString('en-IN')} sq.ft, ${floors}, ${q.pkg ? q.pkg.name : 'custom mix'}, construction ~${inr(rate)}/sq.ft, estimate ${inr(q.total)} incl. GST.`;
      const res = await fetch('/.netlify/functions/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), location: place.trim(), intent: 'Building my dream home', message: brief, channel: 'form', startedAt, website: '' }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Something went wrong. Please try WhatsApp instead.');
      setSent(j.ref || 'received');
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Something went wrong. Please try WhatsApp instead.');
    } finally {
      setSending(false);
    }
  };

  const exportToPDF = async () => {
    if (!contentRef.current) return;
    try {
      const holder = document.createElement('div');
      Object.assign(holder.style, { position: 'absolute', left: '-9999px', width: '210mm', padding: '16mm', background: '#fff' });
      holder.appendChild(contentRef.current.cloneNode(true));
      document.body.appendChild(holder);
      await new Promise((r) => setTimeout(r, 300));
      const canvas = await html2canvas(holder, { scale: 2, backgroundColor: '#ffffff', logging: false });
      document.body.removeChild(holder);
      const pdf = new jsPDF('p', 'mm', 'a4');
      const w = pdf.internal.pageSize.getWidth();
      const h = pdf.internal.pageSize.getHeight();
      const ratio = Math.min(w / canvas.width, h / canvas.height);
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', (w - canvas.width * ratio) / 2, 0, canvas.width * ratio, canvas.height * ratio);
      pdf.save('architect-fee-estimate.pdf');
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Error generating PDF. Please try again.');
    }
  };

  const breakdown = (
    <div className="space-y-2 text-sm">
      {q.lines.map((l) => (
        <div key={l.part.id} className="flex justify-between gap-4 py-1.5 border-b border-gray-100">
          <span className="text-muted-foreground">{l.part.short}</span>
          <span className="font-medium tabular-nums">{inr(l.amount)}</span>
        </div>
      ))}
      <div className="flex justify-between gap-4 py-1.5 border-b border-gray-100">
        <span className="text-muted-foreground">Site visits{q.visitsIncluded ? '' : ` (${visits} × ${inr(schedule.visitRate)})`}</span>
        <span className="font-medium tabular-nums">{q.visitsIncluded ? 'Included' : inr(q.visits)}</span>
      </div>
      <div className="flex justify-between gap-4 py-1.5 border-b border-gray-100">
        <span className="text-muted-foreground">GST ({Math.round(schedule.gst * 100)}%)</span>
        <span className="font-medium tabular-nums">{inr(q.gst)}</span>
      </div>
      <div className="flex justify-between gap-4 pt-2 text-base font-semibold">
        <span>Total</span>
        <span className="text-vs tabular-nums">{inr(q.total)}</span>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background py-8 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-display mb-2 text-vs-dark">Architect's fee calculator</h1>
          <p className="text-muted-foreground text-sm max-w-2xl mx-auto">
            Our design fee is priced per sq.ft of built-up area, by package. Pick a package, then add or remove any part.
            These are the same rates we use in our quotes.
          </p>
        </div>

        <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
          <div className="space-y-6">
            {/* Basic details */}
            <section className="glass-card border border-primary/5 rounded-2xl p-5">
              <p className="text-sm font-medium text-vs-dark mb-3">About your project</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="text-xs text-muted-foreground">Site location
                  <input value={place} onChange={(e) => setPlace(e.target.value.slice(0, 80))} placeholder="e.g. Mangaluru" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-vs-dark" />
                </label>
                <label className="text-xs text-muted-foreground">Floors
                  <select value={floors} onChange={(e) => setFloors(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-vs-dark bg-white">
                    {['Ground only', 'G+1', 'G+2', 'G+3 or more'].map((f) => <option key={f}>{f}</option>)}
                  </select>
                </label>
              </div>
            </section>

            {/* Area and construction standard */}
            <section className="glass-card border border-primary/5 rounded-2xl p-5">
              <label htmlFor="fee-area" className="block text-sm font-medium text-vs-dark mb-2">Built-up area (sq.ft, all floors)</label>
              <div className="flex items-center gap-3">
                <input
                  id="fee-area" type="number" inputMode="numeric" min={300} max={50000} step={50} value={area}
                  onChange={(e) => setArea(Math.max(0, Math.min(50000, Number(e.target.value) || 0)))}
                  className="w-32 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
                <input type="range" min={500} max={10000} step={50} value={Math.min(area, 10000)} onChange={(e) => setArea(Number(e.target.value))} className="flex-1 accent-[#380100]" aria-label="Built-up area" />
              </div>

              <p className="block text-sm font-medium text-vs-dark mt-5 mb-2">Construction standard</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Construction standard">
                {schedule.qualities.map((ql) => (
                  <button
                    key={ql.label} type="button" role="radio" aria-checked={rate === ql.rate} onClick={() => setRate(ql.rate)}
                    className={cn('rounded-lg border-2 p-3 text-left text-sm transition-all', rate === ql.rate ? 'border-vs bg-vs/5' : 'border-gray-200 hover:border-vs/50')}
                  >
                    <span className="block font-medium">{ql.label}</span>
                    <span className="block text-xs text-muted-foreground">~{inr(ql.rate)}/sq.ft build</span>
                    {ql.rate >= schedule.highEnd.from && <span className="block text-xs text-vs mt-0.5">Fees +{highEndPct}%</span>}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                The fee is the same for Basic, Standard and Premium builds. High-end construction (from {inr(schedule.highEnd.from)}/sq.ft) adds {highEndPct}%, for the extra detailing it needs.
                Not sure of your build cost? <a className="underline" href="/estimator/calculate">Use the construction cost estimator</a>.
              </p>
            </section>

            {/* Packages */}
            <section className="glass-card border border-primary/5 rounded-2xl p-5">
              <p className="text-sm font-medium text-vs-dark mb-3">Start from a package</p>
              <div className="grid sm:grid-cols-2 gap-3">
                {schedule.packages.map((p) => {
                  const active = q.pkg?.id === p.id;
                  const r = packageRate(schedule, p) * factor;
                  return (
                    <button
                      key={p.id} type="button" onClick={() => pickPackage(p.parts)} aria-pressed={active}
                      className={cn('relative rounded-xl border-2 p-4 text-left transition-all', active ? 'border-vs bg-vs/5' : 'border-gray-200 hover:border-vs/50')}
                    >
                      {active && <Check className="absolute top-3 right-3 size-4 text-vs" />}
                      <span className="block font-medium text-vs-dark">{p.name}</span>
                      <span className="block text-lg font-semibold text-vs mt-1">{inr(r)}/sq.ft <span className="text-sm font-normal text-muted-foreground">· {inr(area * r)}</span></span>
                      <span className="block text-xs text-muted-foreground mt-1">{p.note}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground mt-3">{q.pkg ? `Selected: ${q.pkg.name}.` : 'Your own mix of the parts below.'}</p>
            </section>

            {/* Parts */}
            <section className="space-y-2">
              {schedule.parts.map((p) => {
                const on = parts.has(p.id) || p.required;
                const line = q.lines.find((l) => l.part.id === p.id);
                return (
                  <label key={p.id} className={cn('grid grid-cols-[20px_1fr_auto] gap-3 items-start rounded-xl border bg-white p-4 cursor-pointer', on ? 'border-vs' : 'border-gray-200')}>
                    <input type="checkbox" checked={on} disabled={p.required} onChange={() => togglePart(p.id)} className="mt-1 size-4 accent-[#380100]" />
                    <span>
                      <span className="block font-medium text-sm text-vs-dark">{p.name}{p.required && <Badge variant="outline" className="ml-2 border-vs/40 text-vs text-[10px]">Core</Badge>}</span>
                      <span className="block text-xs text-muted-foreground mt-1">{p.includes.join(' · ')}</span>
                    </span>
                    <span className="text-right text-sm tabular-nums">
                      <span className="block font-medium">{inr(line ? line.amount : Math.round((area * p.perSqft * factor) / 10) * 10)}</span>
                      <span className="block text-xs text-muted-foreground">{inr(p.perSqft * factor)}/sq.ft</span>
                    </span>
                  </label>
                );
              })}
            </section>

            {/* Visits */}
            <section className="glass-card border border-primary/5 rounded-2xl p-5">
              <div className="flex justify-between items-baseline gap-3 mb-2">
                <label htmlFor="fee-visits" className="text-sm font-medium text-vs-dark">Construction-stage site visits</label>
                <span className="text-sm font-medium">{q.visitsIncluded ? 'Included in project management' : visits ? `${visits} · ${inr(q.visits)}` : 'None'}</span>
              </div>
              <input id="fee-visits" type="range" min={0} max={20} value={visits} disabled={q.visitsIncluded} onChange={(e) => setVisits(Number(e.target.value))} className="w-full disabled:opacity-40" />
              <p className="text-xs text-muted-foreground mt-1">{inr(schedule.visitRate)} per visit, with a short written note after each. Most homes need about 6, at the key structural stages.</p>
            </section>
          </div>

          {/* Summary */}
          <aside className="lg:sticky lg:top-6 space-y-4">
            <motion.div layout className="glass-card border border-vs/20 rounded-2xl p-5">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Your design fee</p>
              <p className="text-3xl font-light text-vs mt-1 tabular-nums">{inr(q.total)}</p>
              <p className="text-xs text-muted-foreground mb-4">
                {inr(q.ratePerSqft)}/sq.ft × {area.toLocaleString('en-IN')} sq.ft{factor > 1 ? ` (high-end +${highEndPct}%)` : ''}, with visits and GST
              </p>
              {breakdown}
              <div className="mt-4 rounded-lg bg-vs/5 border border-vs/10 p-3 text-xs text-vs-dark space-y-1">
                <p className="font-semibold uppercase tracking-wide text-vs">How you pay</p>
                <p>{inr(stages[0]?.amount || 0)} when you appoint us, then in {Math.max(0, stages.length - 1)} stages as the work is delivered. <a href="#fee-stages" className="underline">See each stage</a>.</p>
              </div>
              <div className="grid gap-2 mt-4">
                <Button asChild className="bg-vs hover:bg-vs-light text-white rounded-full">
                  <a href="#fee-contact"><Send className="size-4 mr-2" /> Get this as a formal quote</a>
                </Button>
                <Button onClick={exportToPDF} variant="outline" className="border-vs text-vs hover:bg-vs/5 rounded-full">
                  <Download className="size-4 mr-2" /> Download PDF
                </Button>
              </div>
            </motion.div>
            <p className="flex gap-2 text-xs text-muted-foreground px-1">
              <Info className="size-4 flex-shrink-0" />
              An estimate for a typical home. Your quote may differ after we see the site and brief. Authority fees, surveys and soil tests are extra.
            </p>
          </aside>
        </div>

        {/* Money needed at each stage */}
        <section id="fee-stages" className="glass-card border border-primary/5 rounded-2xl p-5 mt-8 scroll-mt-6">
          <h2 className="text-lg font-display text-vs-dark">Money needed at each stage</h2>
          <p className="text-xs text-muted-foreground mb-3">Including GST. Each payment falls due when that stage is delivered, so you can plan your funds ahead.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs uppercase tracking-wide text-muted-foreground text-left">
                  <th className="py-2 pr-3 font-medium">Stage</th>
                  <th className="py-2 pr-3 font-medium hidden sm:table-cell">Due</th>
                  <th className="py-2 pr-3 font-medium text-right">Share</th>
                  <th className="py-2 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                  {stages.map((st) => (
                    <tr key={st.label} className="border-t border-gray-100">
                      <td className="py-2 pr-3"><span className="text-vs-dark">{st.label}</span><span className="block text-xs text-muted-foreground sm:hidden">{st.when}</span></td>
                      <td className="py-2 pr-3 text-muted-foreground hidden sm:table-cell">{st.when}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-muted-foreground">{st.pct}%</td>
                      <td className="py-2 text-right tabular-nums font-medium">{inr(st.amount)}</td>
                    </tr>
                  ))}
                <tr className="border-t border-gray-200 font-semibold">
                  <td className="py-2 pr-3">Total</td>
                  <td className="hidden sm:table-cell" />
                  <td className="py-2 pr-3 text-right tabular-nums">100%</td>
                  <td className="py-2 text-right tabular-nums text-vs">{inr(q.total)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Contact, last, once they've seen the numbers */}
        <section id="fee-contact" className="glass-card border border-vs/20 rounded-2xl p-5 mt-6 scroll-mt-6">
          {sent ? (
            <div className="text-sm text-vs-dark">
              <p className="text-lg font-display mb-1">Thank you{name.trim() ? `, ${name.trim().split(' ')[0]}` : ''}.</p>
              <p className="text-muted-foreground">We've got your details{sent !== 'received' ? ` (ref ${sent})` : ''} and will email your formal quote within one working day.</p>
            </div>
          ) : (
            <form onSubmit={sendQuoteRequest} className="space-y-3" noValidate>
              <div>
                <h2 className="text-lg font-display text-vs-dark">Get this as a formal quote</h2>
                <p className="text-xs text-muted-foreground">We'll check it against your site and brief and email you a formal quote. No calls unless you ask.</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="text-xs text-muted-foreground">Your name
                  <input value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} autoComplete="name" required className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-vs-dark" />
                </label>
                <label className="text-xs text-muted-foreground">Email
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value.slice(0, 160))} autoComplete="email" required className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-vs-dark" />
                </label>
              </div>
              {sendError && <p className="text-xs text-red-700" role="alert">{sendError}</p>}
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" disabled={sending} className="bg-vs hover:bg-vs-light text-white rounded-full">
                  <Send className="size-4 mr-2" /> {sending ? 'Sending…' : 'Email me the quote'}
                </Button>
                <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(summary)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-sm text-vs underline">
                  <MessageCircle className="size-4 mr-1" /> or send it on WhatsApp
                </a>
              </div>
            </form>
          )}
        </section>

        <div className="mt-8">
          <DiscoverySessionCard contextNote={`I used the fee calculator: ${area} sq.ft, ${q.pkg ? q.pkg.name : 'a custom mix'}, about ${inr(q.total)}.`} />
        </div>

        {/* Content for the PDF */}
        <div className="hidden">
          <div ref={contentRef} style={{ fontFamily: 'Inter, sans-serif', color: '#1a1a1a' }}>
            <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>Design fee estimate</h1>
            <p style={{ color: '#666', marginBottom: 16 }}>Vanilla &amp; Somethin' · vanillasometh.in</p>
            {(name.trim() || place.trim()) && <p style={{ marginBottom: 4 }}>{[name.trim() && `For ${name.trim()}`, place.trim() && `Site: ${place.trim()}`].filter(Boolean).join(' · ')}</p>}
            <p style={{ marginBottom: 4 }}>Built-up area: {area.toLocaleString('en-IN')} sq.ft ({floors}) · construction at about {inr(rate)}/sq.ft</p>
            <p style={{ marginBottom: 16 }}>{q.pkg ? `Package: ${q.pkg.name}` : 'Custom mix of parts'} · {inr(q.ratePerSqft)}/sq.ft</p>
            {breakdown}
            <p style={{ marginTop: 16, fontWeight: 600 }}>Money needed at each stage (incl. GST)</p>
            {stages.map((st) => (
              <p key={st.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, margin: '4px 0' }}><span>{st.label} · {st.when}</span><span>{inr(st.amount)}</span></p>
            ))}
            <p style={{ marginTop: 16, fontSize: 12, color: '#666' }}>
              {Math.round(schedule.advance * 100)}% advance on appointment, then each part on delivery. Indicative estimate; a formal quote follows a site visit.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
