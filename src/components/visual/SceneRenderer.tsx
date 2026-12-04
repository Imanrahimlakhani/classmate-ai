"use client";

import type { SceneVisual } from "@/lib/schemas/visualLesson";
import { EquationStepsScene } from "@/components/visual/scenes/EquationStepsScene";
import { BalanceScaleScene } from "@/components/visual/scenes/BalanceScaleScene";
import { JournalEntryScene } from "@/components/visual/scenes/JournalEntryScene";
import { TAccountScene } from "@/components/visual/scenes/TAccountScene";
import { CalcTableScene } from "@/components/visual/scenes/CalcTableScene";
import { SplitBarScene } from "@/components/visual/scenes/SplitBarScene";
import { PieSplitScene } from "@/components/visual/scenes/PieSplitScene";
import { ProcessFlowScene } from "@/components/visual/scenes/ProcessFlowScene";
import { LabeledDiagramScene } from "@/components/visual/scenes/LabeledDiagramScene";
import { GraphScene } from "@/components/visual/scenes/GraphScene";
import { KeyIdeaScene } from "@/components/visual/scenes/KeyIdeaScene";
import { MistakeAlertScene } from "@/components/visual/scenes/MistakeAlertScene";
import { QuizScene } from "@/components/visual/scenes/QuizScene";

const sceneProps = (
  progress: number,
  playing?: boolean,
  beatIndex?: number,
) => ({ progress, playing, beatIndex });

export function SceneRenderer({
  visual,
  progress,
  playing,
  beatIndex,
  onQuizResolved,
}: {
  visual: SceneVisual;
  progress: number;
  playing?: boolean;
  beatIndex?: number;
  onQuizResolved?: (correct: boolean) => void;
}) {
  const common = sceneProps(progress, playing, beatIndex);

  switch (visual.type) {
    case "equationSteps":
    case "equation_steps":
      return (
        <EquationStepsScene visual={visual} {...common} playing={playing} />
      );
    case "balanceScale":
      return <BalanceScaleScene visual={visual} {...common} />;
    case "journalEntry":
      return <JournalEntryScene visual={visual} {...common} />;
    case "tAccount":
      return <TAccountScene visual={visual} {...common} />;
    case "calcTable":
      return <CalcTableScene visual={visual} {...common} />;
    case "splitBar":
      return <SplitBarScene visual={visual} {...common} />;
    case "pieSplit":
      return <PieSplitScene visual={visual} {...common} />;
    case "processFlow":
    case "diagram":
      return <ProcessFlowScene visual={visual} {...common} />;
    case "labeledDiagram":
      return <LabeledDiagramScene visual={visual} {...common} />;
    case "graph":
      return <GraphScene visual={visual} {...common} />;
    case "keyIdea":
    case "key_point":
      return <KeyIdeaScene visual={visual} {...common} />;
    case "mistakeAlert":
      return <MistakeAlertScene visual={visual} {...common} />;
    case "quiz":
      return (
        <QuizScene
          visual={visual}
          progress={progress}
          onResolved={onQuizResolved ?? (() => {})}
        />
      );
    default: {
      const _exhaustive: never = visual;
      return _exhaustive;
    }
  }
}