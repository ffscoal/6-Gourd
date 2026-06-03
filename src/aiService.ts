import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface StageConfig {
  spawnRate: number;
  enemyTypes: string[];
  speeds: number[];
  formations: number;
  bossBehaviors: string[];
}

export async function generateStageConfig(stage: number, difficulty: string): Promise<StageConfig | null> {
  try {
     const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite", // Faster model for real-time responsiveness
        contents: `Generate a procedural wave composition and boss behavior for a 3D rhythm rail shooter.
Current Stage: ${stage} (Out of 5, 5 is Boss stage)
Difficulty: ${difficulty}

Rules:
- spawnRate: Integer 15 to 60. Lower means faster spawn. Hard/high stage = lower number.
- enemyTypes: Array of enemy types from: hood, cap, umbrella, suit, runway, bottle, rusher, glove, turret. Higher stages should include tougher enemies.
- speeds: Array of speed multipliers, roughly length 3. E.g., [0.8, 1.2, 1.5]
- formations: Group spawn count, 1 to 3.
- bossBehaviors: During stage 5, how should the boss behave? Choose 2-4 from: projectile, voxel_shower, area_denial, proximity_burst, defensive_shield, healing.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
             type: Type.OBJECT,
             properties: {
                spawnRate: { type: Type.INTEGER, description: "Lower is faster (harder)" },
                enemyTypes: { type: Type.ARRAY, items: { type: Type.STRING } },
                speeds: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                formations: { type: Type.INTEGER, description: "Group spawn count" },
                bossBehaviors: { type: Type.ARRAY, items: { type: Type.STRING } }
             },
             required: ["spawnRate", "enemyTypes", "speeds", "formations", "bossBehaviors"]
          }
        }
     });
     
     if (response.text) {
         return JSON.parse(response.text) as StageConfig;
     }
  } catch (err) {
     console.error("AI Generation failed:", err);
  }
  return null;
}
