import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  DoorClosed,
  Play,
  ShieldCheck,
  Users,
  MapPin,
  Info,
  RefreshCw,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { SAMPLE_ROOMS } from '@/data';
import { checkAvailability } from '@/lib/availability';
import { explainAvailability, deriveReasonCode } from '@/lib/explain';
import type { ExplainInput, AdapterMode, ExplainResult } from '@/lib/explain';
import { validateSlotInput } from '@/lib/validation';
import { runPractice12Tests } from '@/lib/practice12';
import type { Practice12Result } from '@/lib/practice12';
import {
  minutesToTime,
  minutesToLabel,
  timeToMinutes,
  nowToTimeStr,
} from '@/lib/time';
import type { Room } from '@/types';

function App() {
  const [rooms] = useState<Room[]>(SAMPLE_ROOMS);
  const [selectedRoomId, setSelectedRoomId] = useState<string>(rooms[0].id);
  const [currentTimeStr, setCurrentTimeStr] = useState<string>(nowToTimeStr());
  const [startTimeStr, setStartTimeStr] = useState<string>('14:00');
  const [endTimeStr, setEndTimeStr] = useState<string>('15:00');
  const [durationStr, setDurationStr] = useState<string>('60');
  const [blockedOverride, setBlockedOverride] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [testResults, setTestResults] = useState<Practice12Result[] | null>(null);
  const [explainResult, setExplainResult] = useState<ExplainResult | null>(null);
  const [isExplaining, setIsExplaining] = useState(false);
  const [adapterMode, setAdapterMode] = useState<AdapterMode>('normal');

  const selectedRoom = useMemo(() => {
    const room = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0];
    // Temporary test switch: applies to the check only, never to stored room data.
    return blockedOverride ? { ...room, blocked: true } : room;
  }, [rooms, selectedRoomId, blockedOverride]);

  const currentTime = useMemo(() => timeToMinutes(currentTimeStr) ?? 0, [currentTimeStr]);
  const startTime = useMemo(() => timeToMinutes(startTimeStr), [startTimeStr]);
  const endTime = useMemo(() => timeToMinutes(endTimeStr), [endTimeStr]);

  const inputError = useMemo(
    () => validateSlotInput(startTime, endTime),
    [startTime, endTime]
  );

  const result = useMemo(() => {
    if (inputError || startTime === null || endTime === null) return null;
    return checkAvailability(selectedRoom, startTime, endTime, currentTime);
  }, [inputError, startTime, endTime, selectedRoom, currentTime]);

  const handleCheck = () => {
    setSubmitted(true);
    setExplainResult(null);
  };

  const handleRunTests = () => {
    setTestResults(runPractice12Tests());
  };

  // Duration <-> end time stay synchronized; the other field is derived.
  const handleDurationChange = (value: string) => {
    setDurationStr(value);
    if (startTime === null) return;
    const minutes = Number(value);
    if (value === '' || !Number.isInteger(minutes) || minutes < 0 || startTime + minutes > 1440) {
      return;
    }
    setEndTimeStr(minutesToTime(startTime + minutes));
  };

  const handleEndTimeChange = (value: string) => {
    setEndTimeStr(value);
    const end = timeToMinutes(value);
    if (startTime === null || end === null || end < startTime) return;
    setDurationStr(String(end - startTime));
  };

  const handleStartTimeChange = (value: string) => {
    setStartTimeStr(value);
    const start = timeToMinutes(value);
    const end = timeToMinutes(endTimeStr);
    if (start === null || end === null || end < start) return;
    setDurationStr(String(end - start));
  };

  const handleResetNow = () => {
    setCurrentTimeStr(nowToTimeStr());
  };

  const handleExplain = async () => {
    if (!result || startTime === null || endTime === null) return;
    const reasonCode = deriveReasonCode(result);
    const input: ExplainInput = {
      roomLabel: selectedRoom.name,
      start: startTime,
      end: endTime,
      isAvailable: result.available,
      reasonCode,
    };
    setIsExplaining(true);
    setExplainResult(null);
    try {
      const res = await explainAvailability(input, adapterMode);
      setExplainResult(res);
    } catch {
      setExplainResult({
        explanation:
          'Unable to generate an explanation right now. Please check your input and try again.',
        source: 'fallback',
      });
    } finally {
      setIsExplaining(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <DoorClosed size={22} />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight">
              Smart Campus Room Availability Checker
            </h1>
            <p className="text-sm text-slate-500 hidden sm:block">
              Check whether a campus room is free for your requested time slot.
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] w-full">
        {/* Form panel */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
          <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
            <Clock size={18} className="text-teal-600" />
            Request a time slot
          </h2>

          {/* Room selector */}
          <label className="block text-sm font-medium mb-1.5" htmlFor="room-select">
            Room
          </label>
          <select
            id="room-select"
            value={selectedRoomId}
            onChange={(e) => {
              setSelectedRoomId(e.target.value);
              setSubmitted(false); setExplainResult(null);
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 bg-white"
          >
            {rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} — {r.building}
                {r.blocked ? ' (Blocked)' : ''}
              </option>
            ))}
          </select>

          {/* Room info chips */}
          <div className="flex flex-wrap gap-2 mt-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
              <MapPin size={12} /> {selectedRoom.building}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
              <Users size={12} /> Seats {selectedRoom.capacity}
            </span>
            {selectedRoom.blocked && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full">
                <AlertTriangle size={12} /> Blocked
              </span>
            )}
          </div>
          {selectedRoom.blocked && selectedRoom.blockReason && (
            <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              {selectedRoom.blockReason}
            </p>
          )}

          {/* Current time */}
          <div className="mt-4">
            <label className="block text-sm font-medium mb-1.5" htmlFor="current-time">
              Current time
            </label>
            <div className="flex gap-2">
              <input
                id="current-time"
                type="time"
                value={currentTimeStr}
                onChange={(e) => {
                  setCurrentTimeStr(e.target.value);
                  setSubmitted(false); setExplainResult(null);
                }}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              />
              <button
                type="button"
                onClick={handleResetNow}
                className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2.5 rounded-lg border border-slate-300 hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                <RefreshCw size={14} /> Now
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500 flex items-center gap-1">
              <Info size={12} className="shrink-0" />
              Simulation option — defaults to the real current time. Booking start must be after this time.
            </p>
          </div>

          {/* Start & End */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="start-time">
                Start time
              </label>
              <input
                id="start-time"
                type="time"
                value={startTimeStr}
                onChange={(e) => {
                  handleStartTimeChange(e.target.value);
                  setSubmitted(false); setExplainResult(null);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5" htmlFor="end-time">
                End time
              </label>
              <input
                id="end-time"
                type="time"
                value={endTimeStr}
                onChange={(e) => {
                  handleEndTimeChange(e.target.value);
                  setSubmitted(false); setExplainResult(null);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
              />
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-sm font-medium mb-1.5" htmlFor="duration-minutes">
              Duration (minutes)
            </label>
            <input
              id="duration-minutes"
              type="number"
              min={0}
              max={120}
              step={5}
              value={durationStr}
              onChange={(e) => {
                handleDurationChange(e.target.value);
                setSubmitted(false); setExplainResult(null);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
            />
            <p className="mt-1 text-xs text-slate-500">
              Synced with the end time. Allowed range: greater than 0, at most 120 minutes.
            </p>
          </div>

          <label className="mt-4 flex items-start gap-2.5 text-sm cursor-pointer select-none">
            <input
              type="checkbox"
              checked={blockedOverride}
              onChange={(e) => {
                setBlockedOverride(e.target.checked);
                setSubmitted(false); setExplainResult(null);
              }}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
            />
            <span>
              <span className="font-medium">Temporarily block this room (test mode)</span>
              <span className="block text-xs text-slate-500">
                For testing AC4 only. Never changes the stored room data.
              </span>
            </span>
          </label>
          {inputError && (
            <p className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {inputError}
            </p>
          )}

          {/* Quick presets */}
          <div className="mt-4">
            <p className="text-xs text-slate-500 mb-2">Quick presets</p>
            <div className="flex flex-wrap gap-2">
              {[
                { label: '30 min', start: '13:00', end: '13:30' },
                { label: '1 hr', start: '14:00', end: '15:00' },
                { label: '2 hr (max)', start: '15:00', end: '17:00' },
                { label: '3 hr (too long)', start: '09:00', end: '12:00' },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setStartTimeStr(p.start);
                    setEndTimeStr(p.end);
                    setSubmitted(false); setExplainResult(null);
                  }}
                  className="text-xs font-medium px-2.5 py-1.5 rounded-full border border-slate-300 text-slate-700 hover:bg-slate-50 active:bg-slate-100 transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Check button */}
          <button
            type="button"
            onClick={handleCheck}
            disabled={!!inputError}
            className="mt-5 w-full inline-flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-medium px-4 py-2.5 rounded-lg transition-colors"
          >
            <CheckCircle2 size={18} />
            Check Availability
          </button>
        </section>

        {/* Result panel */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
          <h2 className="text-base font-semibold mb-4">Result</h2>

          {!submitted && (
            <div className="text-sm text-slate-500 flex items-start gap-2.5 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
              <Info size={18} className="text-slate-400 mt-0.5 shrink-0" />
              <span>
                Pick a room and time slot, then press <strong>Check Availability</strong> to see if it's free.
              </span>
            </div>
          )}

          {submitted && inputError && (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              <XCircle size={22} className="text-red-600 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold text-red-800">Unavailable</p>
                <p className="text-sm text-red-700 mt-0.5">{inputError}</p>
              </div>
            </div>
          )}

          {submitted && !inputError && result && (
            <>
              {/* Decision banner */}
              <div
                className={`flex items-start gap-3 rounded-xl px-4 py-3.5 ${
                  result.available
                    ? 'bg-emerald-50 border border-emerald-200'
                    : 'bg-red-50 border border-red-200'
                }`}
              >
                {result.available ? (
                  <CheckCircle2 size={26} className="text-emerald-600 mt-0.5 shrink-0" />
                ) : (
                  <XCircle size={26} className="text-red-600 mt-0.5 shrink-0" />
                )}
                <div className="min-w-0">
                  <p
                    className={`font-semibold text-lg ${
                      result.available ? 'text-emerald-800' : 'text-red-800'
                    }`}
                  >
                    {result.available ? 'Available' : 'Unavailable'}
                  </p>
                  <p className="text-sm text-slate-600 mt-0.5">
                    {selectedRoom.name} ·{' '}
                    {minutesToLabel(startTime!)}–{minutesToLabel(endTime!)}
                  </p>
                </div>
              </div>

              {/* Reasons (only when unavailable) */}
              {!result.available && result.reasons.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {result.reasons.map((r, i) => (
                    <li
                      key={i}
                      className="text-sm text-red-700 flex items-start gap-2 bg-red-50/60 border border-red-100 rounded-lg px-3 py-2"
                    >
                      <XCircle size={15} className="text-red-500 mt-0.5 shrink-0" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Check list */}
              <div className="mt-4">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                  Validation checks
                </p>
                <ul className="space-y-2">
                  {result.checks.map((c, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 text-sm border-b border-slate-100 pb-2 last:border-0"
                    >
                      {c.passed ? (
                        <CheckCircle2 size={17} className="text-emerald-500 mt-0.5 shrink-0" />
                      ) : (
                        <XCircle size={17} className="text-red-500 mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`font-medium ${
                            c.passed ? 'text-slate-700' : 'text-red-700'
                          }`}
                        >
                          {c.label}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">{c.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="mt-3 text-xs text-slate-400 flex items-center gap-1.5">
                <Info size={13} />
                Checking does not create or modify any booking.
              </p>

              {/* Explain Availability — optional AI-generated explanation */}
              <div className="mt-5 border-t border-slate-200 pt-4">
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles size={16} className="text-sky-600" />
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    Explain Availability
                  </p>
                </div>

                <div className="flex items-center gap-2 mb-3">
                  <label htmlFor="adapter-mode" className="text-xs text-slate-500">
                    Simulate adapter:
                  </label>
                  <select
                    id="adapter-mode"
                    value={adapterMode}
                    onChange={(e) => {
                      setAdapterMode(e.target.value as AdapterMode);
                      setExplainResult(null);
                    }}
                    className="text-xs rounded-md border border-slate-300 px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400"
                  >
                    <option value="normal">Normal</option>
                    <option value="timeout">Simulated timeout</option>
                    <option value="failure">API failure</option>
                    <option value="unavailable">Adapter unavailable</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleExplain}
                  disabled={isExplaining}
                  className="w-full inline-flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-700 active:bg-sky-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-medium px-4 py-2.5 rounded-lg transition-colors"
                >
                  {isExplaining ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Generating explanation…
                    </>
                  ) : (
                    <>
                      <Sparkles size={18} />
                      Explain Availability
                    </>
                  )}
                </button>

                {explainResult && (
                  <div
                    className={`mt-3 rounded-xl border px-4 py-3 ${
                      explainResult.source === 'fallback'
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-sky-50 border-sky-200'
                    }`}
                  >
                    <p
                      className={`text-xs font-semibold uppercase tracking-wide mb-1 ${
                        explainResult.source === 'fallback'
                          ? 'text-amber-700'
                          : 'text-sky-700'
                      }`}
                    >
                      {explainResult.source === 'fallback'
                        ? 'Fallback message'
                        : 'AI-generated explanation'}
                    </p>
                    <p className="text-sm text-slate-700">{explainResult.explanation}</p>
                    <p className="mt-2 text-xs text-slate-400 flex items-start gap-1.5">
                      <Info size={13} className="mt-0.5 shrink-0" />
                      This explanation is generated for convenience. It does not confirm or create a booking — the availability status above is the authoritative result.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Existing bookings for the selected room */}
          <div className="mt-6">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
              Existing bookings — {selectedRoom.name}
            </p>
            {selectedRoom.bookings.length === 0 ? (
              <p className="text-sm text-slate-500">No existing bookings.</p>
            ) : (
              <ul className="space-y-1.5">
                {selectedRoom.bookings.map((b, i) => (
                  <li
                    key={i}
                    className="flex items-center justify-between gap-3 text-sm bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <span className="font-medium text-slate-700 truncate">{b.title}</span>
                    <span className="text-xs text-slate-500 whitespace-nowrap font-mono">
                      {minutesToTime(b.start)}–{minutesToTime(b.end)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>

      {/* Practice #12 Test Results panel */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pb-8 w-full">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold flex items-center gap-2">
                <ShieldCheck size={18} className="text-teal-600" />
                Practice #12 Test Results
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Runs the real rule engine against Room A-101's stored bookings at a fixed simulated
                current time of 08:00.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunTests}
              className="self-start inline-flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-900 active:bg-slate-950 text-white font-medium text-sm px-4 py-2.5 rounded-lg transition-colors"
            >
              <Play size={16} />
              Run All Tests
            </button>
          </div>

          {testResults && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead>
                    <tr className="text-left text-xs font-semibold text-slate-500 uppercase tracking-wide border-b border-slate-200">
                      <th className="py-2 pr-3">Test</th>
                      <th className="py-2 pr-3">Expected</th>
                      <th className="py-2 pr-3">Actual</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {testResults.map((t) => (
                      <tr
                        key={t.id}
                        className="border-b border-slate-100 last:border-0 align-top"
                      >
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <span className="font-semibold">{t.id}</span>
                          <span className="block text-xs text-slate-500">{t.description}</span>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{t.expected}</td>
                        <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{t.actual}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full ${
                              t.passed
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {t.passed ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                            {t.passed ? 'PASS' : 'FAIL'}
                          </span>
                        </td>
                        <td className="py-2.5 text-xs text-slate-500">{t.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-slate-400">
                {testResults.filter((t) => t.passed).length} of {testResults.length} tests passed.
              </p>
            </>
          )}
        </div>
      </section>

      <footer className="max-w-5xl mx-auto px-4 sm:px-6 py-6 text-center text-xs text-slate-400">
        Fictional sample data · No real bookings are created · Smart Campus Demo
      </footer>
    </div>
  );
}

export default App;
