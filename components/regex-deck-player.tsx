"use client";

import { useEffect, useMemo, useState } from "react";
import { withBasePath } from "@/lib/paths";

type Choice = "A" | "B" | "C" | "D";

type QuizQuestion = {
  id: string;
  prompt: string;
  choices: Record<Choice, string>;
  answer: Choice;
  why: string;
};

const slideLabels = [
  "Title · 7 functions",
  "Game plan",
  "Why native regex",
  "Where regex shows up",
  "Compat 170",
  "Check · extract · clean",
  "Checkpoint quiz 1",
  "COUNT · INSTR",
  "Checkpoint quiz 2",
  "MATCHES · SPLIT",
  "Checkpoint quiz 3",
  "Cheat-sheet matrix",
  "MAX / LOB rules",
  "Flags & collation",
  "Combined checkpoint",
] as const;

/** Full-export slide numbers used after dropping about-me (02) and closing (17). */
const slideFiles = [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16] as const;

const quizzesBySlideFile: Record<number, QuizQuestion[]> = {
  8: [
    {
      id: "q1",
      prompt: "Find codes like AB1234 (2 letters + 4 digits)",
      choices: {
        A: "WHERE Code LIKE 'AB1234'",
        B: "WHERE REGEXP_LIKE(Code, '^[A-Z]{2}\\d{4}$')",
        C: "WHERE REGEXP_COUNT(Code) = 1",
        D: "WHERE REGEXP_LIKE(Code, 'AB1234', 'g')",
      },
      answer: "B",
      why: "Anchors make an exact match. LIKE needs wildcards; 'g' is not a T-SQL flag.",
    },
    {
      id: "q2",
      prompt: "Remove every non-digit from a phone number",
      choices: {
        A: "REGEXP_SUBSTR(Phone, '\\d+')",
        B: "REGEXP_LIKE(Phone, '\\D')",
        C: "REGEXP_REPLACE(Phone, '\\D')",
        D: "REGEXP_COUNT(Phone, '\\d')",
      },
      answer: "C",
      why: "REPLACE with an empty replacement strips every \\D match.",
    },
  ],
  10: [
    {
      id: "q3",
      prompt: "How many 3-digit codes in '404, 500, 503'?",
      choices: {
        A: "REGEXP_INSTR(...) → 3",
        B: "REGEXP_COUNT(..., '\\d{3}') → 3",
        C: "REGEXP_LIKE(...) → 3",
        D: "REGEXP_SUBSTR(...) → 3",
      },
      answer: "B",
      why: "Only COUNT answers “how many?”",
    },
    {
      id: "q4",
      prompt: "In 'Order #9042!' where does \\d+ start?",
      choices: {
        A: "0 (Python style)",
        B: "7",
        C: "8 (T-SQL 1-based)",
        D: "12",
      },
      answer: "C",
      why: "T-SQL is 1-based. The digit 9 starts at position 8.",
    },
  ],
  12: [
    {
      id: "q5",
      prompt: "Split tags on commas OR pipes OR spaces",
      choices: {
        A: "STRING_SPLIT(tags, ',| ')",
        B: "REGEXP_SUBSTR(tags, '[,|\\s]+')",
        C: "FROM REGEXP_SPLIT_TO_TABLE(tags, '[,|\\s]+')",
        D: "SELECT REGEXP_SPLIT_TO_TABLE(...)",
      },
      answer: "C",
      why: "SPLIT_TO_TABLE belongs in FROM / APPLY. A TVF in the SELECT list is wrong.",
    },
    {
      id: "q6",
      prompt: "Get every #hashtag as its own row",
      choices: {
        A: "REGEXP_SUBSTR(Body, '#\\w+')",
        B: "CROSS APPLY REGEXP_MATCHES(Body, '#\\w+')",
        C: "REGEXP_COUNT(Body, '#\\w+')",
        D: "REGEXP_LIKE(Body, '#\\w+')",
      },
      answer: "B",
      why: "MATCHES returns every match as a row through CROSS APPLY.",
    },
  ],
};

const slides = slideFiles.map((fileNumber, index) => ({
  fileNumber,
  label: slideLabels[index],
  src: `/images/blog/regex-in-sqlserver-2025/slides/slide-${String(fileNumber).padStart(2, "0")}.png`,
  quiz: quizzesBySlideFile[fileNumber] ?? null,
}));

export function RegexDeckPlayer() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [picked, setPicked] = useState<Choice | null>(null);
  const [revealed, setRevealed] = useState(false);

  const slide = slides[index];
  const inQuiz = Boolean(slide.quiz);
  const question = slide.quiz?.[quizIndex] ?? null;

  function resetQuiz() {
    setQuizIndex(0);
    setPicked(null);
    setRevealed(false);
  }

  function showSlide(nextIndex: number) {
    setIndex((nextIndex + slides.length) % slides.length);
    resetQuiz();
  }

  useEffect(() => {
    if (paused || inQuiz) return;
    const timer = window.setInterval(() => {
      setIndex((value) => {
        const next = (value + 1) % slides.length;
        return next;
      });
      resetQuiz();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [paused, inQuiz, index]);

  const progress = useMemo(() => `${String(index + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`, [index]);

  function go(delta: number) {
    showSlide(index + delta);
  }

  function choose(option: Choice) {
    if (revealed || !question) return;
    setPicked(option);
    setRevealed(true);
  }

  function nextQuizStep() {
    if (!slide.quiz) return;
    if (quizIndex < slide.quiz.length - 1) {
      setQuizIndex((value) => value + 1);
      setPicked(null);
      setRevealed(false);
      return;
    }
    setPaused(false);
    go(1);
  }

  return (
    <figure className="regex-deck-player" aria-label="Interactive DP-800 regex checkpoint practice">
      <div className="regex-deck-stage">
        <img
          key={slide.src}
          className={`regex-deck-image${inQuiz ? " quiz-dimmed" : ""}`}
          src={withBasePath(slide.src)}
          alt={`Deck slide: ${slide.label}`}
        />

        {inQuiz && question ? (
          <div className="regex-quiz-overlay" role="dialog" aria-modal="false" aria-labelledby="regex-quiz-prompt">
            <p className="regex-quiz-kicker">Checkpoint paused — pick an answer</p>
            <h4 id="regex-quiz-prompt">{question.prompt}</h4>
            <div className="regex-quiz-choices">
              {(Object.keys(question.choices) as Choice[]).map((option) => {
                const selected = picked === option;
                const isCorrect = option === question.answer;
                const state = !revealed ? "" : isCorrect ? "correct" : selected ? "wrong" : "muted";
                return (
                  <button
                    key={option}
                    type="button"
                    className={state}
                    disabled={revealed}
                    onClick={() => choose(option)}
                  >
                    <span>{option}</span>
                    <code>{question.choices[option]}</code>
                  </button>
                );
              })}
            </div>
            {revealed && (
              <div className={`regex-quiz-reveal ${picked === question.answer ? "ok" : "no"}`}>
                <strong>{picked === question.answer ? "Correct" : `Not quite — answer is ${question.answer}`}</strong>
                <p>{question.why}</p>
                <button type="button" onClick={nextQuizStep}>
                  {quizIndex < (slide.quiz?.length ?? 1) - 1 ? "Next question" : "Continue deck"}
                </button>
              </div>
            )}
          </div>
        ) : null}

        <div className="regex-deck-controls">
          <div className="regex-deck-dots">
            {slides.map((item, slideIndex) => (
              <button
                key={item.src}
                type="button"
                className={slideIndex === index ? "active" : item.quiz ? "quiz" : ""}
                onClick={() => showSlide(slideIndex)}
                aria-label={`Go to ${item.label}`}
                aria-current={slideIndex === index ? "true" : undefined}
              />
            ))}
            <span>{progress}</span>
          </div>
          <div>
            <button type="button" onClick={() => go(-1)} aria-label="Previous slide">‹</button>
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              aria-label={paused || inQuiz ? "Play slideshow" : "Pause slideshow"}
              disabled={inQuiz && !revealed}
            >
              {paused || inQuiz ? "▶" : "Ⅱ"}
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next slide">›</button>
          </div>
        </div>
      </div>
      <figcaption>
        <strong>{slide.label}</strong>
        {inQuiz
          ? " — paused for a DP-800-style checkpoint. Choose A–D, then continue."
          : " — autoplays every 5 seconds. Blue quiz dots pause for your answer."}
      </figcaption>
    </figure>
  );
}
