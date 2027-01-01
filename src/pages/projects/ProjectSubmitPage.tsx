// ============================================================================
// NBTE TVET Research & Innovation — Submission wizard
// Four steps · the exact 39-question instrument · conditional questions,
// None-exclusive choices, file limits, autosave and a real submission.
// ============================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { API_ENABLED } from '../../data/config';
import { stageProjectDocumentLinks, stageProjectDocuments } from '../../store/portalApi';
import { MediaLinkField, providerOf } from '../../components/media/MediaLinkField';
import { Icon } from '../../components/ui/icons';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { useAuthUser } from '../../store/authStore';
import {
  PROJECT_QUESTIONS,
  addProject,
  institutionCanSubmit,
  nextProjectRef,
  usePortalData,
} from '../../store/portalStore';
import type { SupportingDoc } from '../../store/portalStore';
import { DECLARATIONS, QUESTIONS_BY_STEP, STEPS } from '../../domain/instrument';
import { isQuestionVisible, questionIssues, validateAnswers } from '../../rules/validation';
import type { ValidationIssue } from '../../rules/validation';
import { toast } from '../../store/toastStore';
import {
  ACCEPTED_DOCS,
  ACCEPTED_PHOTO,
  MAX_DOCUMENTS,
  formatBytes,
  readPhoto,
  validateDocument,
  validatePhoto,
} from '../../utils/files';
import { confirmDialog } from '../../components/ui/ConfirmDialog';

const DRAFT_KEY = 'nbte-project-draft';

interface Draft {
  institution_id: string;
  answers: Record<string, string>;
  declarations: boolean[];
  photo_url: string;
  photo_name: string;
  documents: SupportingDoc[];
}

const EMPTY_DRAFT: Draft = {
  institution_id: '',
  answers: {},
  declarations: [false, false, false],
  photo_url: '',
  photo_name: '',
  documents: [],
};

function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) return { ...EMPTY_DRAFT, ...(JSON.parse(raw) as Partial<Draft>) };
  } catch {
    /* ignore */
  }
  return EMPTY_DRAFT;
}

export default function ProjectSubmitPage() {
  const navigate = useNavigate();
  const user = useAuthUser();
  const data = usePortalData();
  // Links-only media (Settings → Media & files): institutions host their own files and share links.
  const linksOnly = API_ENABLED && Boolean((data.settings as { mediaLinksOnly?: boolean }).mediaLinksOnly);
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<Draft>(loadDraft);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [savedAt, setSavedAt] = useState('');
  const [busy, setBusy] = useState(false);

  const institution = data.institutions.find((i) => i.id === draft.institution_id);
  const canSubmit = institution ? institutionCanSubmit(institution.id) : { ok: false, reason: 'Choose an institution.' };
  const stepQuestions = QUESTIONS_BY_STEP(step);
  const answered = PROJECT_QUESTIONS.filter((q) => q.type !== 'auto' && String(draft.answers[q.key] ?? '').trim()).length;
  const progress = Math.round(((step - 1) / STEPS.length) * 100);

  // Default and locked institution details.
  useEffect(() => {
    setDraft((prev) => {
      if (prev.institution_id) return prev;
      return { ...prev, institution_id: user?.institution_id || data.institutions[0]?.id || '' };
    });
  }, [user, data.institutions]);

  useEffect(() => {
    if (!institution) return;
    setDraft((prev) => {
      const answers = { ...prev.answers };
      const locked: Record<string, string> = {
        q1: institution.name,
        q2: institution.state,
        q3: institution.zone,
        q4: institution.desk_officer_name,
        q5: institution.desk_officer_designation,
        q6: institution.desk_officer_email,
        q7: institution.desk_officer_phone,
      };
      Object.entries(locked).forEach(([key, value]) => {
        answers[key] = value;
      });
      if (!answers.q32) answers.q32 = 'Pending';
      if (!answers.q33) answers.q33 = prev.photo_url ? 'Pending' : 'No photo';
      if (!answers.q34) answers.q34 = 'None';
      return { ...prev, answers };
    });
  }, [institution]);

  // Autosave on every change, plus a 30-second safety save.
  useEffect(() => {
    const save = () => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        setSavedAt(new Date().toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' }));
      } catch {
        /* ignore quota */
      }
    };
    save();
    const timer = window.setInterval(save, 30_000);
    return () => window.clearInterval(timer);
  }, [draft]);

  const setAnswer = (key: string, value: string) =>
    setDraft((prev) => {
      const answers = { ...prev.answers, [key]: value };
      if (key === 'q29' && !value) {
        answers.q33 = 'No photo';
        answers.q30 = '';
      }
      return { ...prev, answers };
    });

  const setDeclaration = (index: number, value: boolean) =>
    setDraft((prev) => {
      const declarations = [...prev.declarations];
      declarations[index] = value;
      return { ...prev, declarations };
    });

  // API mode: the real files, uploaded to private storage after the record is created.
  const docFiles = useRef(new Map<string, File>());

  const addDocument = (files: FileList | null) => {
    if (!files?.length) return;
    const accepted: SupportingDoc[] = [];
    for (const file of Array.from(files)) {
      const error = validateDocument(file);
      if (error) {
        toast.error('Document not added', `${file.name}: ${error}`);
        continue;
      }
      accepted.push({ name: file.name, size: file.size, type: file.type });
      docFiles.current.set(file.name, file);
    }
    setDraft((prev) => ({
      ...prev,
      documents: [...prev.documents, ...accepted].slice(0, MAX_DOCUMENTS),
    }));
  };

  const uploadPhoto = async (file: File | null) => {
    if (!file) return;
    const error = validatePhoto(file);
    if (error) {
      toast.error('Photo not added', error);
      return;
    }
    try {
      setBusy(true);
      const dataUrl = await readPhoto(file);
      setDraft((prev) => ({
        ...prev,
        photo_url: dataUrl,
        photo_name: file.name,
        answers: { ...prev.answers, q29: file.name, q33: prev.answers.q33 === 'No photo' ? 'Pending' : prev.answers.q33 },
      }));
      toast.success('Photo added', `${file.name} (${formatBytes(file.size)}) will be compressed for local storage.`);
    } catch (err) {
      toast.error('Photo not added', err instanceof Error ? err.message : 'Unable to read the image.');
    } finally {
      setBusy(false);
    }
  };

  const answersWithMeta = useMemo<Record<string, string>>(() => {
    const answers = { ...draft.answers };
    if (draft.photo_url) {
      if (!answers.q29) answers.q29 = draft.photo_name || 'photo.jpg';
      if (!answers.q33 || answers.q33 === 'No photo') answers.q33 = 'Pending';
    } else {
      answers.q29 = '';
      answers.q33 = 'No photo';
    }
    if (draft.documents.length) answers.q31 = draft.documents.map((d) => d.name).join(', ');
    return answers;
  }, [draft]);

  const validateStep = (): ValidationIssue[] => {
    const all = validateAnswers(answersWithMeta, draft.declarations).filter(
      (issue) => {
        const question = PROJECT_QUESTIONS.find((q) => q.key === issue.key);
        return question ? question.step <= step : true;
      },
    );
    return all;
  };

  const next = () => {
    const found = validateStep();
    if (found.length) {
      setIssues(found);
      toast.error('Check this step', `${found.length} item${found.length === 1 ? '' : 's'} need attention.`);
      return;
    }
    setIssues([]);
    setStep((s) => Math.min(STEPS.length, s + 1));
    const content = document.querySelector('.wizard-card');
    content?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const back = () => {
    setIssues([]);
    setStep((s) => Math.max(1, s - 1));
  };

  const autofill = () => {
    const answers = { ...draft.answers };
    const inst = institution;
    Object.assign(answers, {
      q1: inst?.name ?? '', q2: inst?.state ?? '', q3: inst?.zone ?? '',
      q4: inst?.desk_officer_name ?? '', q5: inst?.desk_officer_designation ?? '',
      q6: inst?.desk_officer_email ?? '', q7: inst?.desk_officer_phone ?? '',
      q8: answers.q8 || 'Solar-Powered Water Purification System',
      q9: answers.q9 || 'School of Engineering and Technology',
      q10: answers.q10 || '2025–2026',
      q11: answers.q11 || 'Dr Musa Ibrahim and a four-person project team',
      q12: answers.q12 || inst?.desk_officer_email || '',
      q13: answers.q13 || 'Innovation or prototype',
      q14: answers.q14 || 'Completed',
      q15: answers.q15 || 'Field tested',
      q16: answers.q16 || 'Test results, Demonstration record, Photo',
      q17: answers.q17 || 'Rural households and smallholder farmers lack reliable access to affordable, safe water. The unit is designed for community cooperatives and local technicians.',
      q18: answers.q18 || 'A solar-powered purification unit built from locally available materials, cutting the cost of safe water by about 35 percent.',
      q19: answers.q19 || 'A prototype was built and field-tested for eight weeks with 24 households. Turbidity fell by 96 percent and the unit operated for 30 days without a grid connection.',
      q20: answers.q20 || 'The pilot covered one community and one season; long-term membrane and filter performance is not yet verified.',
      q21: answers.q21 || 'Testing, Certification',
      q22: answers.q22 || 'Existing partner',
      q23: answers.q23 || 'GreenTech Solutions',
      q24: answers.q24 || 'Technical support, Testing',
      q25: answers.q25 || 'The unit can be fabricated by local workshops and sold through water cooperatives, with a service and spare-parts model.',
      q26: answers.q26 || 'Funding, Testing',
      q27: answers.q27 || 'Run a 90-day pilot with two cooperatives and publish the independent test report.',
      q28: answers.q28 || 'A solar-powered water purification unit that supplies safe drinking water to rural communities without grid electricity. It combines sand filtration, activated carbon and UV treatment in a locally fabricated frame, and costs about 35 percent less than imported alternatives.',
      q30: answers.q30 || 'The purification unit during a field demonstration in Bauchi State.',
      q32: answers.q32 || 'Yes',
      q33: draft.photo_url ? answers.q33 || 'Yes' : 'No photo',
      q34: answers.q34 || 'None',
      q35: answers.q35 || `${inst?.code ?? 'INST'}/CLR/2026/001`,
      q36: answers.q36 || inst?.desk_officer_name || '',
      q37: answers.q37 || 'Registrar',
    });
    setDraft((prev) => ({ ...prev, answers, declarations: [true, true, true] }));
    toast.info('Sample answers added', 'Every question now has a realistic demonstration answer.');
  };

  const submit = () => {
    const all = validateAnswers(answersWithMeta, draft.declarations);
    if (all.length) {
      setIssues(all);
      setStep(PROJECT_QUESTIONS.find((q) => q.key === all[0].key)?.step ?? 4);
      toast.error('Submission blocked', `${all.length} validation item${all.length === 1 ? '' : 's'} must be fixed.`);
      return;
    }
    if (!institution) {
      toast.error('Submission blocked', 'Choose an institution.');
      return;
    }
    try {
      if (API_ENABLED) {
        stageProjectDocuments(draft.documents.map((d) => docFiles.current.get(d.name)).filter((f): f is File => Boolean(f)));
        stageProjectDocumentLinks(draft.documents.filter((d) => d.url).map((d) => ({ url: d.url as string, name: d.name })));
      }
      const project = addProject({
        institution_id: institution.id,
        title: answersWithMeta.q8,
        category: answersWithMeta.q13,
        project_type: answersWithMeta.q13,
        summary: answersWithMeta.q28,
        answers: answersWithMeta,
        photo_url: draft.photo_url,
        has_photo: Boolean(draft.photo_url),
        photo_caption: answersWithMeta.q30,
        declarations: draft.declarations,
        restrictions: answersWithMeta.q34,
        clearance_reference: answersWithMeta.q35,
        authorising_officer: answersWithMeta.q36,
        authorising_designation: answersWithMeta.q37,
        documents: draft.documents,
        submit: true,
      });
      localStorage.removeItem(DRAFT_KEY);
      toast.success('Project submitted', API_ENABLED ? `“${project.title}” is on its way to the NBTE clearance queue.` : `${project.project_ref} is now in the NBTE clearance queue.`);
      navigate(`/projects/${project.id}`);
    } catch (err) {
      toast.error('Submission failed', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const clearDraft = async () => {
    if (!(await confirmDialog({ title: 'Clear this draft?', body: 'All answers entered here will be lost.', tone: 'warning', confirmLabel: 'Clear draft' }))) return;
    localStorage.removeItem(DRAFT_KEY);
    setDraft({ ...EMPTY_DRAFT, institution_id: user?.institution_id || data.institutions[0]?.id || '' });
    setStep(1);
    setIssues([]);
    toast.info('Draft cleared', 'You can start a fresh submission.');
  };

  const issueMap = questionIssues(issues);

  const renderQuestion = (question: (typeof PROJECT_QUESTIONS)[number]) => {
    if (!isQuestionVisible(question, answersWithMeta)) return null;
    const value = draft.answers[question.key] ?? '';
    const error = issueMap.get(question.key)?.[0];
    const common = {
      id: `q-${question.key}`,
      className: 'question-card',
      'data-question': question.key,
    } as const;

    let control: ReactNode = null;

    if (question.type === 'locked') {
      control = (
        <div className="locked-field">
          <span className="locked-field__icon" aria-hidden="true">🔒</span>
          <input id={`ans-${question.key}`} className="input" value={value} readOnly aria-readonly="true" />
        </div>
      );
    } else if (question.type === 'textarea') {
      control = (
        <>
          <textarea
            id={`ans-${question.key}`}
            className="input"
            rows={question.key === 'q28' ? 5 : 3}
            value={value}
            maxLength={question.maxLength}
            onChange={(e) => setAnswer(question.key, e.target.value)}
            aria-describedby={error ? `err-${question.key}` : undefined}
            aria-invalid={Boolean(error)}
          />
          {question.maxLength && (
            <div className="question-counter">
              <span className={value.length > question.maxLength * 0.9 ? 'is-near' : ''}>
                {value.length}/{question.maxLength} characters
              </span>
              <span>Two or three sentences recommended</span>
            </div>
          )}
        </>
      );
    } else if (question.type === 'select') {
      control = (
        <select
          id={`ans-${question.key}`}
          className="input"
          value={question.key === 'q33' && !draft.photo_url ? 'No photo' : value}
          disabled={question.key === 'q33' && !draft.photo_url}
          onChange={(e) => setAnswer(question.key, e.target.value)}
        >
          <option value="">Select…</option>
          {question.options?.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      );
    } else if (question.type === 'multiselect') {
      const selected = value.split(',').map((v) => v.trim()).filter(Boolean);
      const none = question.options?.find((o) => o.startsWith('None')) ?? '';
      control = (
        <div className="choice-grid">
          {question.options?.map((option) => {
            const checked = selected.includes(option);
            const isNone = option === none;
            const disabled = none ? (!isNone && selected.includes(none)) || (isNone && selected.some((s) => s !== none)) : false;
            return (
              <label className={`choice-chip ${checked ? 'is-checked' : ''}`} key={option}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={() => {
                    const nextValues = checked
                      ? selected.filter((s) => s !== option)
                      : isNone
                        ? [option]
                        : [...selected.filter((s) => s !== none), option];
                    setAnswer(question.key, nextValues.join(', '));
                  }}
                />
                <span>{option}</span>
              </label>
            );
          })}
        </div>
      );
    } else if (question.type === 'file' && question.key === 'q29') {
      control = draft.photo_url ? (
        <div className="upload-preview">
          <img src={draft.photo_url} alt="Project photograph preview" />
          <div>
            <strong>{draft.photo_name || 'Project photograph'}</strong>
            <p>{draft.photo_url.startsWith('https://') ? <>Hosted on {providerOf(draft.photo_url)} — NBTE keeps only the link. If the preview is blank, make the file public.</> : 'Compressed for local storage. Photo clearance will be checked at the gate.'}</p>
            <Button
              variant="ghost"
              size="sm"
              type="button"
              onClick={() => setDraft((prev) => ({
                ...prev,
                photo_url: '', photo_name: '',
                answers: { ...prev.answers, q29: '', q30: '', q33: 'No photo' },
              }))}
            >
              Remove photo
            </Button>
          </div>
        </div>
      ) : linksOnly ? (
        <MediaLinkField
          kind="image"
          onAdd={(url, name) => setDraft((prev) => ({
            ...prev,
            photo_url: url,
            photo_name: name,
            answers: { ...prev.answers, q29: url, q33: prev.answers.q33 === 'No photo' ? 'Pending' : prev.answers.q33 },
          }))}
        />
      ) : (
        <label className="upload-drop">
          <input
            type="file"
            accept={ACCEPTED_PHOTO.join(',')}
            onChange={(e) => void uploadPhoto(e.target.files?.[0] ?? null)}
            disabled={busy}
          />
          <span className="upload-drop__icon" aria-hidden="true">↑</span>
          <strong>{busy ? 'Processing photo…' : 'Choose a JPG or PNG'}</strong>
          <small>Up to 5 MB. The image is compressed before it is stored locally.</small>
        </label>
      );
    } else if (question.type === 'file' && question.key === 'q31') {
      control = (
        <div>
          {linksOnly ? (
            <MediaLinkField
              kind="document"
              withName
              disabled={draft.documents.length >= MAX_DOCUMENTS}
              onAdd={(url, name) => setDraft((prev) => ({
                ...prev,
                documents: [...prev.documents, { name, size: 0, type: 'link', url, is_link: true }].slice(0, MAX_DOCUMENTS),
              }))}
            />
          ) : (
          <label className="upload-drop upload-drop--compact">
            <input
              type="file"
              multiple
              accept={ACCEPTED_DOCS.join(',')}
              onChange={(e) => addDocument(e.target.files)}
              disabled={draft.documents.length >= MAX_DOCUMENTS}
            />
            <strong>Add supporting documents</strong>
            <small>Up to 3 PDF or Word files, 5 MB each. {draft.documents.length}/3 added.</small>
          </label>
          )}
          {draft.documents.length > 0 && (
            <ul className="doc-list">
              {draft.documents.map((doc, index) => (
                <li key={`${doc.name}-${index}`}>
                  <span className="doc-list__name">{doc.url && <Icon name="link" size={13} />} {doc.name}</span>
                  <span className="doc-list__meta">{doc.url ? providerOf(doc.url) : formatBytes(doc.size)}</span>
                  <button
                    type="button"
                    className="doc-list__remove"
                    aria-label={`Remove ${doc.name}`}
                    onClick={() => setDraft((prev) => ({ ...prev, documents: prev.documents.filter((_, i) => i !== index) }))}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      );
    } else if (question.type === 'declaration') {
      control = (
        <div className="declaration-list">
          {DECLARATIONS.map((declaration, index) => (
            <label className="declaration" key={declaration}>
              <input
                type="checkbox"
                checked={draft.declarations[index]}
                onChange={(e) => setDeclaration(index, e.target.checked)}
              />
              <span>{declaration}</span>
            </label>
          ))}
        </div>
      );
    } else if (question.type === 'auto') {
      control = (
        <div className="locked-field">
          <span className="locked-field__icon" aria-hidden="true">⏱</span>
          <input id={`ans-${question.key}`} className="input" value="Filled automatically when you submit" readOnly aria-readonly="true" />
        </div>
      );
    } else {
      control = (
        <Input
          id={`ans-${question.key}`}
          value={value}
          onChange={(e) => setAnswer(question.key, e.target.value)}
          placeholder="Enter your answer…"
          maxLength={question.maxLength}
        />
      );
    }

    return (
      <div {...common} key={question.key}>
        <div className="question-card__head">
          <span className="question-number">Q{question.order}</span>
          <div>
            <label htmlFor={`ans-${question.key}`} className="question-label">
              {question.label}
              {question.type !== 'file' && question.key !== 'q30' && <span className="required-dot" aria-hidden="true">*</span>}
            </label>
            {question.hint && <p className="question-hint">{question.hint}</p>}
          </div>
          <Badge variant={question.visibility === 'public' ? 'success' : question.visibility === 'public_if_cleared' ? 'info' : 'neutral'}>
            {question.visibility === 'public' ? 'Public' : question.visibility === 'public_if_cleared' ? 'Public if cleared' : question.visibility === 'private' ? 'Private' : 'Internal'}
          </Badge>
        </div>
        {control}
        {error && <p className="field-error" id={`err-${question.key}`}>{error}</p>}
      </div>
    );
  };

  return (
    <div className="wizard-page">
      <div className="page-header page-header--row">
        <div>
          <p className="page-eyebrow">Projects / New submission</p>
          <h1>Submit a project</h1>
          <p>Four steps · 39 questions · draft saved {savedAt || 'locally'}</p>
        </div>
        <div className="page-header__actions">
          <Button variant="ghost" type="button" onClick={autofill}>Fill sample answers</Button>
        </div>
      </div>

      {institution && !canSubmit.ok && (
        <div className="alert alert-danger" role="alert" data-tour="wizard-blocked">
          <strong>Submissions blocked.</strong> {canSubmit.reason}
        </div>
      )}

      <div className="wizard-progress" data-tour="wizard-progress">
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${Math.max(6, progress + 12)}%` }} />
        </div>
        <div className="progress-steps">
          {STEPS.map((s) => (
            <button
              type="button"
              key={s.step}
              className={`progress-step ${step > s.step ? 'completed' : ''} ${step === s.step ? 'active' : ''}`}
              onClick={() => { if (s.step < step) setStep(s.step); }}
              aria-current={step === s.step ? 'step' : undefined}
            >
              <span className="step-number">{step > s.step ? '✓' : s.step}</span>
              <span className="step-label">{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      <Card className="wizard-card" data-tour="wizard-card">
        <div className="wizard-card__body">
          {issues.length > 0 && (
            <div className="validation-summary" role="alert" tabIndex={-1}>
              <strong>Please fix {issues.length} item{issues.length === 1 ? '' : 's'} before continuing.</strong>
              <ul>
                {issues.slice(0, 6).map((issue) => (
                  <li key={issue.key}>
                    <a href={`#q-${issue.key}`} onClick={() => {
                      const question = PROJECT_QUESTIONS.find((q) => q.key === issue.key);
                      if (question) setStep(question.step);
                      setTimeout(() => document.getElementById(`q-${issue.key}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
                    }}>
                      {issue.message}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="wizard-step__head">
            <div>
              <p className="page-eyebrow">Step {step} of {STEPS.length}</p>
              <h3>{STEPS[step - 1].label}</h3>
              <p>{STEPS[step - 1].hint}</p>
            </div>
            <div className="wizard-step__meta">
              <Badge variant="info">{answered}/38 answered</Badge>
              {institution && <Badge variant={canSubmit.ok ? 'success' : 'danger'}>{canSubmit.ok ? institution.code : 'Blocked'}</Badge>}
            </div>
          </div>

          {step === 1 && (
            <div className="field field--full" style={{ marginBottom: '1.25rem' }}>
              <label className="field-label" htmlFor="wiz-inst">Submitting institution</label>
              <select
                id="wiz-inst"
                className="input"
                value={draft.institution_id}
                onChange={(e) => setDraft((prev) => ({ ...prev, institution_id: e.target.value }))}
                disabled={user?.role === 'institution_desk_officer'}
              >
                <option value="">Select institution…</option>
                {data.institutions.map((i) => (
                  <option key={i.id} value={i.id}>{i.name} ({i.code})</option>
                ))}
              </select>
              <span className="field-hint">Q1–Q7 are locked and filled from the institution profile.</span>
            </div>
          )}

          <div className="question-list">
            {stepQuestions.map(renderQuestion)}
          </div>

          {step === 4 && (
            <div className="submit-review-panel">
              <h3>Review before submission</h3>
              <p>Submitting creates a permanent reference number and locks these answers until a reviewer responds.</p>
              <div className="review-summary">
                <div className="review-item"><span>Institution</span><strong>{institution?.name ?? '—'}</strong></div>
                <div className="review-item"><span>Project title</span><strong>{answersWithMeta.q8 || '—'}</strong></div>
                <div className="review-item"><span>Category</span><strong>{answersWithMeta.q13 || '—'}</strong></div>
                <div className="review-item"><span>Development stage</span><strong>{answersWithMeta.q15 || '—'}</strong></div>
                <div className="review-item"><span>Summary clearance</span><Badge variant={answersWithMeta.q32 === 'Yes' ? 'success' : 'warning'}>{answersWithMeta.q32 || 'Pending'}</Badge></div>
                <div className="review-item"><span>Photo clearance</span><Badge variant={answersWithMeta.q33 === 'Yes' || answersWithMeta.q33 === 'No photo' ? 'success' : 'warning'}>{answersWithMeta.q33 || 'Pending'}</Badge></div>
                <div className="review-item review-item--full"><span>Public summary</span><p>{answersWithMeta.q28}</p></div>
              </div>
              <div className="project-ref-preview">
                <strong>Project reference</strong>
                <span className="ref-value">{institution ? nextProjectRef(institution.id) : 'NBTE/CODE/YEAR/NNNN'}</span>
                <small className="ref-note">Generated automatically on submission. Drafts never receive a number.</small>
              </div>
            </div>
          )}

          <div className="wizard-actions" data-tour="wizard-actions">
            <Button variant="subtle" type="button" onClick={clearDraft}>Clear draft</Button>
            <div className="wizard-actions__right">
              {step > 1 && <Button variant="ghost" type="button" onClick={back}>Back</Button>}
              {step < STEPS.length ? (
                <Button variant="primary" type="button" onClick={next}>Continue</Button>
              ) : (
                <Button variant="primary" type="button" onClick={submit} disabled={!canSubmit.ok}>Submit project</Button>
              )}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
