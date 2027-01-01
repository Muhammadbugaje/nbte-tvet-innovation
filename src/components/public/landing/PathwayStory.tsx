// ============================================================================
// "The pathway" — a pinned, scroll-scrubbed story (Apple product-page style).
// The section is tall; its stage sticks to the viewport while scroll moves a
// progress rail through four chapters. Each chapter swaps a live mini-screen
// in a glass device: the 39-question form filling, a reviewer being assigned,
// ten checks ticking, and the showcase going live.
// Reduced motion: a plain four-card list.
// ============================================================================

import { useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';

export interface Chapter { step: string; title: string; text: string; icon: string }

const EASE = [0.22, 1, 0.36, 1] as const;

function FormScreen() {
  const rows = ['Institution', 'Project title', 'Category', 'Summary', 'Photograph', 'Declarations'];
  return (
    <div className="ps-screen">
      <div className="ps-screen__bar"><span /><span /><span /><b>Submit innovation · 39 questions</b></div>
      {rows.map((r, i) => (
        <motion.div key={r} className="ps-field" initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0, transition: { delay: 0.08 * i, ease: EASE, duration: 0.5 } }}>
          <small>{r}</small>
          <div className="ps-field__track"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: 1, transition: { delay: 0.25 + 0.12 * i, duration: 0.7, ease: EASE } }} /></div>
        </motion.div>
      ))}
      <motion.div className="ps-pill ps-pill--green" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: 1.1 } }}>Ready to submit ✓</motion.div>
    </div>
  );
}

function AssignScreen() {
  const people = [['AM', 'Dr. Amina M.', 'Renewable energy'], ['GO', 'Engr. Gifted O.', 'Agri-tech'], ['YA', 'Prof. Yusuf A.', 'Manufacturing']];
  return (
    <div className="ps-screen">
      <div className="ps-screen__bar"><span /><span /><span /><b>NBTE desk · assign a reviewer</b></div>
      <div className="ps-ticket"><strong>KADPOLY-2027-014</strong><small>Solar crop dryer · complete</small></div>
      {people.map(([ini, name, field], i) => (
        <motion.div key={name} className={`ps-person ${i === 0 ? 'is-chosen' : ''}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.1 + i * 0.1, ease: EASE, duration: 0.5 } }}>
          <span className="ps-avatar">{ini}</span><span><strong>{name}</strong><small>{field}</small></span>
          {i === 0 && <motion.em initial={{ scale: 0 }} animate={{ scale: 1, transition: { delay: 0.7, type: 'spring', stiffness: 400, damping: 16 } }}>Assigned</motion.em>}
        </motion.div>
      ))}
      <motion.div className="ps-pill" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.9 } }}>Due in 14 days · reviewer notified</motion.div>
    </div>
  );
}

function ReviewScreen() {
  const checks = ['Originality', 'Feasibility', 'Safety', 'Cost', 'Impact', 'Evidence', 'Ethics', 'Scalability', 'Clarity', 'Sustainability'];
  return (
    <div className="ps-screen">
      <div className="ps-screen__bar"><span /><span /><span /><b>Committee review · 10 checks</b></div>
      <div className="ps-checks">
        {checks.map((c, i) => (
          <motion.div key={c} className="ps-check" initial={{ opacity: 0.35 }} animate={{ opacity: 1, transition: { delay: 0.1 + i * 0.09 } }}>
            <motion.span initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0, transition: { delay: 0.15 + i * 0.09, type: 'spring', stiffness: 500, damping: 18 } }}>✓</motion.span>{c}
          </motion.div>
        ))}
      </div>
      <div className="ps-score"><small>Score</small><motion.strong initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1, transition: { delay: 1.1, type: 'spring' } }}>86 · A</motion.strong></div>
    </div>
  );
}

function PublishScreen() {
  return (
    <div className="ps-screen ps-screen--publish">
      <div className="ps-screen__bar"><span /><span /><span /><b>Public showcase</b></div>
      <motion.div className="ps-card" initial={{ opacity: 0, y: 30, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 160, damping: 18, delay: 0.1 } }}>
        <div className="ps-card__img"><motion.i initial={{ x: '-120%' }} animate={{ x: '120%', transition: { delay: 0.6, duration: 1.1, ease: EASE } }} /></div>
        <strong>Solar crop dryer for smallholder farms</strong>
        <small>Kaduna Polytechnic · Agri-tech</small>
        <div className="ps-gate">{['Cleared', 'Photo', 'Caption', 'Summary', 'Rules', 'Live'].map((g, i) => (
          <motion.span key={g} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.5 + i * 0.08 } }}>{g}</motion.span>
        ))}</div>
      </motion.div>
      {Array.from({ length: 14 }).map((_, i) => (
        <motion.b key={i} className="ps-spark" style={{ left: `${10 + ((i * 37) % 80)}%` }}
          initial={{ y: 0, opacity: 0 }} animate={{ y: -140 - (i % 4) * 30, opacity: [0, 1, 0], transition: { delay: 0.9 + i * 0.05, duration: 1.4, ease: 'easeOut' } }} />
      ))}
    </div>
  );
}

const SCREENS = [FormScreen, AssignScreen, ReviewScreen, PublishScreen];

export function PathwayStory({ chapters }: { chapters: Chapter[] }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 26, mass: 0.35 });
  const deviceRotate = useTransform(progress, [0, 0.5, 1], [-6, 0, 6]);
  const deviceY = useTransform(progress, [0, 1], [30, -30]);
  const glowX = useTransform(progress, [0, 1], ['10%', '90%']);
  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    const i = Math.min(chapters.length - 1, Math.max(0, Math.floor(v * chapters.length * 0.999)));
    setActive((cur) => (cur === i ? cur : i));
  });

  if (reduce) {
    return (
      <div className="how-grid">
        {chapters.map((c) => (
          <article className="how-card" key={c.step}><span className="how-card__step">{c.step}</span><h3>{c.title}</h3><p>{c.text}</p></article>
        ))}
      </div>
    );
  }

  const Screen = SCREENS[active] ?? FormScreen;
  return (
    <section ref={ref} className="pathway" style={{ height: `${chapters.length * 85 + 40}vh` }} aria-label="How a project reaches the showcase">
      <div className="pathway__stick">
        <motion.div className="pathway__glow" style={{ left: glowX }} aria-hidden="true" />
        <div className="pathway__copy">
          <span className="landing-kicker">The pathway</span>
          <h2>From campus prototype to national showcase</h2>
          <ol className="pathway__steps">
            <motion.span className="pathway__rail" style={{ scaleY: progress }} aria-hidden="true" />
            {chapters.map((c, i) => (
              <li key={c.step} className={i === active ? 'is-active' : i < active ? 'is-done' : ''}>
                <span className="pathway__num">{c.step}</span>
                <div>
                  <h3>{c.title}</h3>
                  <AnimatePresence initial={false}>
                    {i === active && (
                      <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto', transition: { duration: 0.35, ease: EASE } }} exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }}>
                        {c.text}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              </li>
            ))}
          </ol>
          <p className="pathway__hint" aria-hidden="true">Keep scrolling <span>↓</span></p>
        </div>
        <motion.div className="pathway__device" style={{ rotateY: deviceRotate, y: deviceY, transformPerspective: 1200 }}>
          <AnimatePresence mode="wait">
            <motion.div key={active} className="pathway__screen"
              initial={{ opacity: 0, scale: 0.96, filter: 'blur(8px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transition: { duration: 0.45, ease: EASE } }}
              exit={{ opacity: 0, scale: 1.02, filter: 'blur(6px)', transition: { duration: 0.22 } }}>
              <Screen />
            </motion.div>
          </AnimatePresence>
          <div className="pathway__dots" aria-hidden="true">{chapters.map((c, i) => <i key={c.step} className={i === active ? 'is-on' : ''} />)}</div>
        </motion.div>
      </div>
    </section>
  );
}
