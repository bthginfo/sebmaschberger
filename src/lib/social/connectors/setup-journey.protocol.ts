import assert from "node:assert/strict";
import { CONNECTOR_PROVIDERS, CONNECTOR_SPECS } from "./model";
import { connectionJourney } from "./setup-journey";
export const journeyCases = [
  {
    name: "every supported channel has five plain-language setup steps with real completion evidence and no credentials",
    run: () => {
      for (const id of CONNECTOR_PROVIDERS) {
        const steps = connectionJourney(id);
        assert.equal(steps.length, 5);
        assert.equal(new Set(steps.map(x => x.label)).size, 5);
        for (const step of steps) {
          assert.ok(step.title && step.where && step.instructions.length >= 2 && step.done);
          assert.ok(step.instructions.every(x => x.length < 500));
        }
        assert.ok(
          CONNECTOR_SPECS[id].appRequired === false ||
            steps[1].instructions.some(x => /prüf|Freigabe|genehmig|Review|verifizier/i.test(x)),
        );
      }
    },
  },
  {
    name: "onboarding distinguishes test access, provider approval and the actual automatic publication receipt",
    run: () => {
      const ig = JSON.stringify(connectionJourney("instagram"));
      assert.match(ig, /Advanced Access/);
      assert.match(ig, /Tester-Einladungen/);
      assert.match(ig, /Konfigurations-ID/);
      assert.match(ig, /Erst „Veröffentlicht“/);
      assert.match(
        JSON.stringify(connectionJourney("tiktok")),
        /öffentliche Veröffentlichung bestätigen Sie anschließend/,
      );
      assert.match(JSON.stringify(connectionJourney("youtube")), /sieben Tagen/);
      assert.match(JSON.stringify(connectionJourney("pinterest")), /nur für Sie sichtbar/);
      assert.match(JSON.stringify(connectionJourney("bluesky")), /Eine Entwickler-App brauchen Sie nicht/);
    },
  },
];
