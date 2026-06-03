import p5 from 'p5';
import { GameState, Projectile, EnemyProjectile, HeatZone, Particle } from './types';
import { WeatherParticle, CollectionEffect, FloatingText } from './particles';
import { generateStageConfig, StageConfig } from './aiService';

// Audio imports
const shadowScoreUrl = '/shadows_of_the_6ix.mp3';
const lobbyScoreUrl = '/lobby_score.mp3';
const setupScoreUrl = '/setup_score.mp3';
const loomingScoreUrl = '/looming_score.mp3';
const finalDefenseScoreUrl = '/final_defense_score.mp3';
const sixSoundUrl = '/six_sound.mp3';

export const sketch = (p: p5) => {
      // --- State & UI ---
      let currentState = GameState.CINEMATIC;
      let cinematicTimer = 0;
      let difficulty: 'Easy' | 'Normal' | 'Hard' = 'Normal';
      let transitionTimer = 0;
      let uiGraphics: p5.Graphics;
      // p5 WEBGL text() is unreliable without loadFont, so we use a 2D graphics buffer for crisp HUD branding.

      let weather: WeatherParticle[] = [];
      let floatingTexts: FloatingText[] = [];
      let collectionEffects: CollectionEffect[] = [];

      let framesWithoutDamage = 0;
      let backToBackTimer = 0;
      let hasInteracted = false;
      
      // --- Audio System ---
      let audioCtx: AudioContext | null = null;

      let lobbyTrack: HTMLAudioElement;
      let setupTrack: HTMLAudioElement;
      let loomingTrack: HTMLAudioElement;
      let finalDefenseTrack: HTMLAudioElement;
      let sixSoundTrack: HTMLAudioElement;

      const MUSIC_FADE_SPEED = 0.01;

      const fadeTrack = (track: HTMLAudioElement | undefined, targetVolume: number, isRewardTrack = false) => {
        if (!track || !hasInteracted) return;
        
        if (targetVolume > 0 && track.paused) {
           track.volume = 0;
           if (isRewardTrack && audioCtx && !rewardSource) {
               try {
                   rewardSource = audioCtx.createMediaElementSource(track);
                   fftAnalyser = audioCtx.createAnalyser();
                   fftAnalyser.fftSize = 256;
                   rewardSource.connect(fftAnalyser);
                   fftAnalyser.connect(audioCtx.destination);
               } catch (e) {
                   console.log('Audio router setup failed', e);
               }
           }
           let playPromise = track.play();
           if (playPromise !== undefined) {
               playPromise.catch(() => {});
           }
        }
        
        if (track.volume < targetVolume) {
           track.volume = Math.min(targetVolume, track.volume + MUSIC_FADE_SPEED);
        } else if (track.volume > targetVolume) {
           track.volume = Math.max(0, track.volume - MUSIC_FADE_SPEED);
           if (track.volume === 0 && !track.paused) {
               track.pause();
           }
        }
      };

      const updateMusic = () => {
        try {
          if (!audioCtx) {
             audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
          }
          if (audioCtx.state === 'suspended' && (p.mouseIsPressed || p.keyIsDown(32))) {
             audioCtx.resume();
          }

          let volLobby = 0, volSetup = 0, volLooming = 0, volDefense = 0, volReward = 0;

          if (currentState === GameState.CINEMATIC || currentState === GameState.START || currentState === GameState.START_TRANSITION || currentState === GameState.GAMEOVER) {
             volLobby = 0.5;
          } else if (currentState === GameState.PLAY || currentState === GameState.PAUSE || currentState === GameState.TRANSITION) {
             if (stage < 3) {
                 volSetup = 0.5;
             } else if (stage < 5) {
                 volLooming = 0.5;
             } else {
                 volDefense = 0.5;
             }
          } else if (currentState === GameState.WIN) {
             volReward = 0.5;
          }

          fadeTrack(lobbyTrack, volLobby);
          fadeTrack(setupTrack, volSetup);
          fadeTrack(loomingTrack, volLooming);
          fadeTrack(finalDefenseTrack, volDefense);
          fadeTrack(rewardTrack, volReward, true);
        } catch(e) {}
      };

      const playSixSound = () => {
        try {
          if (sixSoundTrack) {
            console.log("Playing sixSoundTrack, src:", sixSoundTrack.src);
            // Unmute if necessary and play
            sixSoundTrack.currentTime = 0;
            sixSoundTrack.volume = 1.0; // Adjust volume as needed
            let playPromise = sixSoundTrack.play();
            if (playPromise !== undefined) {
              playPromise.catch(() => {});
            }
          }
        } catch (err) {
          console.error("Audio initialization error:", err);
        }
      };

      const playSynthesizerSound = (type: 'spawn' | 'impact') => {
        if (!audioCtx) return;
        try {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          
          const now = audioCtx.currentTime;
          if (type === 'spawn') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(300, now);
            osc.frequency.exponentialRampToValueAtTime(600, now + 0.1);
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(0.015, now + 0.05); // subtle volume
            gain.gain.linearRampToValueAtTime(0, now + 0.2);
            osc.start(now);
            osc.stop(now + 0.2);
          } else if (type === 'impact') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(120, now);
            osc.frequency.exponentialRampToValueAtTime(40, now + 0.1);
            gain.gain.setValueAtTime(0, now);
            gain.gain.linearRampToValueAtTime(0.03, now + 0.02);
            gain.gain.linearRampToValueAtTime(0, now + 0.1);
            osc.start(now);
            osc.stop(now + 0.1);
          }
        } catch (e) {
          console.error('Audio synth error:', e);
        }
      };

      // --- Optimized Geometry Holders ---
      let sixModel: any, usbModel: any, playerModel: any;
      let hoodModel: any, drumModel: any, capModel: any, umbrellaModel: any;
      let suitModel: any, runwayModel: any, bottleModel: any, gloveModel: any;
      let crownModel: any, signModel: any;
      let recordModel: any, leafModel: any, owlPowerupModel: any, pulsePowerupModel: any;

      // Simplified US Map Vertices for 3D Extrusion
      const usVertices = [
        [-200, -100], [-150, -120], [-100, -130], [-50, -125], [0, -120], 
        [50, -130], [100, -140], [150, -130], [200, -100], [220, -50], 
        [200, 20], [180, 80], [150, 120], [100, 140], [50, 130], 
        [0, 140], [-50, 130], [-100, 140], [-150, 120], [-200, 80], 
        [-220, 20], [-210, -50]
      ];

      const drawHood = () => {
        p.fill(200, 0, 0); p.box(40, 50, 40);
        for(let j=0; j<3; j++) {
          p.push(); p.translate(0, -30 - j*10, 0); p.box(30 - j*8, 10, 30 - j*8); p.pop();
        }
      };

      const drawDrum = () => {
        p.fill(100); p.box(50, 15, 50);
        p.fill(200);
        for(let x=-1; x<=1; x++) {
          for(let y=-1; y<=1; y++) {
            p.push(); p.translate(x*15, -10, y*15); p.fill(p.color(p.random(255), p.random(255), 0)); p.box(10, 5, 10); p.pop();
          }
        }
      };

      const drawCap = () => {
        p.fill(0, 20, 60); p.box(45, 15, 45);
        p.push(); p.translate(0, 5, 15); p.box(50, 5, 25); p.pop();
        p.fill(255, 215, 0); p.push(); p.translate(0, -3, 23); p.box(8, 8, 2); p.pop();
      };

      const drawUmbrella = () => {
        p.fill(128, 0, 128);
        for(let j=0; j<5; j++) {
          p.push(); p.translate(0, -j*8, 0); p.box(45 - j*8, 8, 45 - j*8); p.pop();
        }
        p.fill(50); p.push(); p.translate(0, 15, 0); p.box(5, 40, 5); p.pop();
      };

      const drawSuit = () => {
        p.fill(220, 0, 0); p.box(40, 55, 25);
        p.fill(255); p.push(); p.translate(0, -20, 13); p.box(10, 15, 2); p.pop();
        p.fill(0); p.push(); p.translate(0, -18, 14); p.box(4, 10, 2); p.pop();
      };

      const drawRunway = () => {
        p.fill(30); p.box(120, 5, 40);
        p.fill(255);
        for(let x=-2; x<=2; x++) { p.push(); p.translate(x*25, -3, 0); p.box(10, 2, 2); p.pop(); }
      };

      const drawBottle = () => {
        p.fill(0, 80, 0); p.box(25, 60, 25);
        p.push(); p.translate(0, -40, 0); p.box(12, 30, 12); p.pop();
        p.fill(255, 215, 0); p.push(); p.translate(0, -25, 0); p.box(27, 20, 27); p.pop();
      };

      const drawGlove = () => {
        p.fill(255); p.box(40, 45, 15);
        p.push(); p.translate(-15, 10, 0); p.box(10, 25, 10); p.pop();
      };

      const drawCrown = () => {
        p.fill(255, 215, 0); p.box(50, 15, 50);
        for(let j=0; j<4; j++) { p.push(); p.rotateY(p.QUARTER_PI + j*p.HALF_PI); p.translate(25, -15, 0); p.box(10, 30, 10); p.pop(); }
      };

      const drawPlayer = () => {
        p.fill(255, 215, 0); p.box(40, 50, 40);
        p.push(); p.translate(0, -35, 0); p.box(30, 30, 30); p.pop();
        p.push(); p.translate(-22, 0, 0); p.box(10, 40, 30); p.pop();
        p.push(); p.translate(22, 0, 0); p.box(10, 40, 30); p.pop();
        p.fill(0); p.push(); p.translate(-8, -40, 15); p.box(5); p.pop();
        p.push(); p.translate(8, -40, 15); p.box(5); p.pop();
      };

      const draw6ix = () => {
        const sz = 240; // Mega-Scaled (3x previous 80)
        const redColor = p.color(220, 20, 60);
        const whiteColor = p.color(245);
        for (let r = 0; r < p.TWO_PI; r += 0.4) {
          let x = p.round(p.cos(r) * 3);
          let y = p.round(p.sin(r) * 3) + 3;
          p.push(); p.translate(x * sz, y * sz, 0); p.fill((x + y) % 2 === 0 ? redColor : whiteColor); p.box(sz); p.pop();
        }
        for (let ty = 0; ty < 6; ty++) {
          let tx = -3;
          p.push(); p.translate(tx * sz, (-ty + 3) * sz, 0); p.fill((tx + ty) % 2 === 0 ? redColor : whiteColor); p.box(sz); p.pop();
        }
      };

      const drawUSB = () => {
        const scale = 12; // Increased scale for US
        const depth = 200; // Increased depth for US
        
        p.push();
        // Face rendering with Flag colors (Canton + Stripes)
        p.beginShape(p.TRIANGLES);
        usVertices.forEach((v, i) => {
          const nextV = usVertices[(i + 1) % usVertices.length];
          
          // Logic: Blue Canton (Top-Left 40% Width, 50% Height)
          // BBox: X [-220, 220], Y [-140, 140]
          // Canton roughly: X < -44, Y < 0
          if (v[0] < -44 && v[1] < 0) p.fill(20, 30, 100); 
          else if (p.floor(v[1] / 20) % 2 === 0) p.fill(180, 0, 0); // Red stripes
          else p.fill(245); // White stripes
          
          p.vertex(0, 0, depth/2);
          p.vertex(v[0] * scale, v[1] * scale, depth/2);
          p.vertex(nextV[0] * scale, nextV[1] * scale, depth/2);
        });
        p.endShape();

        // Extrusion sides with consistent coloring
        for(let i=0; i<usVertices.length; i++){
          let v1 = usVertices[i];
          let v2 = usVertices[(i+1)%usVertices.length];
          
          if (v1[0] < -44 && v1[1] < 0) p.fill(20, 30, 100);
          else if (p.floor(v1[1] / 20) % 2 === 0) p.fill(180, 0, 0);
          else p.fill(245);

          p.beginShape();
          p.vertex(v1[0]*scale, v1[1]*scale, -depth/2);
          p.vertex(v2[0]*scale, v2[1]*scale, -depth/2);
          p.vertex(v2[0]*scale, v2[1]*scale, depth/2);
          p.vertex(v1[0]*scale, v1[1]*scale, depth/2);
          p.endShape(p.CLOSE);
        }
        
        // Stars
        p.fill(255);
        for(let j=0; j<20; j++) {
           p.push();
           p.translate(p.random(-250, -50), p.random(-150, -10), depth/2 + 5);
           p.box(10);
           p.pop();
        }
        p.pop();
      };

      // --- Physics & Player ---
      let player = {
        pos: p.createVector(0, 0, 0),
        vel: p.createVector(0, 0, 0),
        accel: 2.5,
        friction: 0.9,
        maxSpeed: 15,
        vibe: 100,
        score: 0,
        displayScore: 0,
        combo: 0,
        comboTimer: 0,
        pulseRadius: 0,
        pulseOrigin: p.createVector(0, 0, 0),
        pulseActive: false,
        inThe6ix: false,
        invincibilityTimer: 0,
        multiplierTimer: 0,
        shieldActive: false,
        pulseBoosterTimer: 0,
        hitFlash: 0,
        scoreBumpTimer: 0
      };

      let projectiles: any[] = [];
      let heatZones: any[] = [];
      let stars: p5.Vector[] = [];
      let vibeDust: {x: number, y: number, z: number, offsetTime: number}[] = [];
      let enemyProjectiles: any[] = [];
      let sugarParticles: any[] = [];
      let stage = 1;
      
      // Stage 5 Boss State
      let bossActive = false;
      let bossHealth = 1000;
      let maxBossHealth = 1000;
      let bossPos = {x: 0, y: -400, z: -300};
      let bossHitFlash = 0;
      
      let currentStageConfig: StageConfig | null = null;
      let isFetchingConfig = false;

      const fetchStageConfig = () => {
         isFetchingConfig = true;
         generateStageConfig(stage, difficulty).then((cfg) => {
             if (cfg) currentStageConfig = cfg;
         }).finally(() => {
             isFetchingConfig = false;
         });
      };
      
      let usbZOffset = -5000;
      let usbTargetZ = -5000;
      let sugarRushTimer = 0;
      let screenShake = 0;
      const stageTargets = [1000, 2500, 5000, 8000, 15000, 90000];

      // Camera Control State
      let camDist = 2000;
      let camRotY = 0;
      let camRotX = -0.6;

      // --- Performance: Geometry Building ---
      const buildModels = () => {
        // @ts-ignore
        if (p.beginGeometry) {
          const sz = 240;
          const redColor = p.color(220, 20, 60); 
          const whiteColor = p.color(245);
          const goldColor = p.color(255, 215, 0);

          // @ts-ignore
          const startGeom = () => { p.strokeWeight(1); p.stroke(0, 40); p.beginGeometry(); };

          // 1. THE 6IX (Mega-Scaled)
          // @ts-ignore
          startGeom();
          for (let r = 0; r < p.TWO_PI; r += 0.4) {
            let x = p.round(p.cos(r) * 3);
            let y = p.round(p.sin(r) * 3) + 3;
            p.push(); p.translate(x * sz, y * sz, 0); p.fill((x + y) % 2 === 0 ? redColor : whiteColor); p.stroke(0); p.box(sz); p.pop();
          }
          for (let ty = 0; ty < 6; ty++) {
            let tx = -3;
            p.push(); p.translate(tx * sz, (-ty + 3) * sz, 0); p.fill((tx + ty) % 2 === 0 ? redColor : whiteColor); p.stroke(0); p.box(sz); p.pop();
          }
          // @ts-ignore
          sixModel = p.endGeometry();

          // 2. US MAP BORDER (Solid Voxel Block with Top Texture)
          // @ts-ignore
          startGeom();
          const usScale = 14;
          const usDepth = 300;
          
          // Render as a single cohesive voxel-style extruded block
          p.fill(245); p.stroke(0);
          p.beginShape(p.TRIANGLES);
          for(let i=0; i<usVertices.length; i++) {
            let v1 = usVertices[i];
            let v2 = usVertices[(i+1)%usVertices.length];
            // Unified Stars and Stripes logic for the TOP surface
            if (v1[0] < -44 && v1[1] < 0) p.fill(20, 30, 100);
            else if (p.floor(v1[1] / 15) % 2 === 0) p.fill(p.color(200, 20, 40));
            else p.fill(255);
            
            p.vertex(0, 0, usDepth/2);
            p.vertex(v1[0] * usScale, v1[1] * usScale, usDepth/2);
            p.vertex(v2[0] * usScale, v2[1] * usScale, usDepth/2);
          }
          p.endShape();

          // Sides (Cohesive Block Sides)
          p.fill(150);
          for(let i=0; i<usVertices.length; i++){
            let v1 = usVertices[i];
            let v2 = usVertices[(i+1)%usVertices.length];
            p.beginShape();
            p.vertex(v1[0]*usScale, v1[1]*usScale, -usDepth/2);
            p.vertex(v2[0]*usScale, v2[1]*usScale, -usDepth/2);
            p.vertex(v2[0]*usScale, v2[1]*usScale, usDepth/2);
            p.vertex(v1[0]*usScale, v1[1]*usScale, usDepth/2);
            p.endShape(p.CLOSE);
          }
          // @ts-ignore
          usbModel = p.endGeometry();

          // 3. GOLDEN VOXEL OWL (Player)
          // @ts-ignore
          startGeom();
          p.fill(goldColor);
          p.box(40, 50, 40); // Body
          p.push(); p.translate(0, -35, 0); p.box(30, 30, 30); p.pop(); // Head
          p.push(); p.translate(-22, 0, 0); p.box(10, 40, 30); p.pop(); // Left Wing
          p.push(); p.translate(22, 0, 0); p.box(10, 40, 30); p.pop(); // Right Wing
          p.fill(0);
          p.push(); p.translate(-8, -40, 15); p.box(5); p.pop(); // Eye L
          p.push(); p.translate(8, -40, 15); p.box(5); p.pop(); // Eye R
          // @ts-ignore
          playerModel = p.endGeometry();

          // 4. RED HOOD (The Boogeyman)
          // @ts-ignore
          startGeom();
          p.fill(200, 0, 0);
          p.box(40, 50, 40);
          for(let i=0; i<3; i++) {
            p.push(); p.translate(0, -30 - i*10, 0); p.box(30 - i*8, 10, 30 - i*8); p.pop();
          }
          // @ts-ignore
          hoodModel = p.endGeometry();

          // 5. DRUM MACHINE (The Producer)
          // @ts-ignore
          startGeom();
          p.fill(100); p.box(50, 15, 50);
          p.fill(200);
          for(let x=-1; x<=1; x++) {
            for(let y=-1; y<=1; y++) {
              p.push(); p.translate(x*15, -10, y*15); p.fill(p.random([goldColor, redColor, p.color(0, 255, 0)])); p.box(10, 5, 10); p.pop();
            }
          }
          // @ts-ignore
          drumModel = p.endGeometry();

          // 6. OFFICER CAP
          // @ts-ignore
          startGeom();
          p.fill(0, 20, 60); p.box(45, 15, 45); // Top
          p.push(); p.translate(0, 5, 15); p.box(50, 5, 25); p.pop(); // Brim
          p.fill(255, 215, 0); p.push(); p.translate(0, -3, 23); p.box(8, 8, 2); p.pop(); // Badge
          // @ts-ignore
          capModel = p.endGeometry();

          // 7. PURPLE UMBRELLA
          // @ts-ignore
          startGeom();
          p.fill(128, 0, 128);
          for(let i=0; i<5; i++) {
            p.push(); p.translate(0, -i*8, 0); p.box(45 - i*8, 8, 45 - i*8); p.pop();
          }
          p.fill(50); p.push(); p.translate(0, 15, 0); p.box(5, 40, 5); p.pop(); // Handle
          // @ts-ignore
          umbrellaModel = p.endGeometry();

          // 8. RED SUIT (The XO)
          // @ts-ignore
          startGeom();
          p.fill(220, 0, 0); p.box(40, 55, 25);
          p.fill(255); p.push(); p.translate(0, -20, 13); p.box(10, 15, 2); p.pop(); // Shirt
          p.fill(0); p.push(); p.translate(0, -18, 14); p.box(4, 10, 2); p.pop(); // Tie
          // @ts-ignore
          suitModel = p.endGeometry();

          // 9. RUNWAY
          // @ts-ignore
          startGeom();
          p.fill(30); p.box(120, 5, 40);
          p.fill(255);
          for(let x=-2; x<=2; x++) {
            p.push(); p.translate(x*25, -3, 0); p.box(10, 2, 2); p.pop();
          }
          // @ts-ignore
          runwayModel = p.endGeometry();

          // 10. CHAMPAGNE BOTTLE
          // @ts-ignore
          startGeom();
          p.fill(0, 80, 0); p.box(25, 60, 25);
          p.push(); p.translate(0, -40, 0); p.box(12, 30, 12); p.pop();
          p.fill(goldColor); p.push(); p.translate(0, -25, 0); p.box(27, 20, 27); p.pop(); // Label
          // @ts-ignore
          bottleModel = p.endGeometry();

          // 11. WHITE GLOVE
          // @ts-ignore
          startGeom();
          p.fill(255); p.box(40, 45, 15);
          p.push(); p.translate(-15, 10, 0); p.box(10, 25, 10); p.pop(); // Thumb
          // @ts-ignore
          gloveModel = p.endGeometry();

          // 12. CROWN
          // @ts-ignore
          startGeom();
          p.fill(goldColor); p.box(50, 15, 50);
          for(let i=0; i<4; i++) {
            p.push(); p.rotateY(p.QUARTER_PI + i*p.HALF_PI); p.translate(25, -15, 0); p.box(10, 30, 10); p.pop();
          }
          // @ts-ignore
          crownModel = p.endGeometry();

          // 13. NEWBURY PARK SIGN
          // @ts-ignore
          startGeom();
          p.fill(100); p.box(5, 150, 5); // Post
          p.fill(0, 100, 50); p.push(); p.translate(0, -60, 0); p.box(100, 40, 5); p.pop(); // Board
          // @ts-ignore
          signModel = p.endGeometry();

          // 14. PLATINUM RECORD (Multiplier)
          // @ts-ignore
          startGeom();
          p.fill(200); p.rotateX(p.HALF_PI); p.cylinder(30, 2);
          p.fill(0); p.cylinder(10, 3);
          // @ts-ignore
          recordModel = p.endGeometry();

          // 15. MAPLE LEAF (Shield)
          // @ts-ignore
          startGeom();
          p.fill(220, 20, 60);
          p.box(40, 40, 10);
          p.push(); p.rotateZ(p.QUARTER_PI); p.box(30, 30, 12); p.pop();
          p.push(); p.translate(0, 30, 0); p.box(8, 25, 8); p.pop(); // Stem
          // @ts-ignore
          leafModel = p.endGeometry();

          // 16. OWL POWERUP (Invincibility)
          // @ts-ignore
          startGeom();
          p.fill(goldColor);
          p.scale(0.6);
          p.box(40, 50, 40);
          p.push(); p.translate(0, -35, 0); p.box(30, 30, 30); p.pop();
          p.push(); p.translate(-22, 0, 0); p.box(10, 40, 30); p.pop();
          p.push(); p.translate(22, 0, 0); p.box(10, 40, 30); p.pop();
          // @ts-ignore
          owlPowerupModel = p.endGeometry();

          // 17. PULSE POWERUP (Screen Clearer)
          // @ts-ignore
          startGeom();
          p.fill(255, 0, 255);
          p.push();
          for(let i=0; i<3; i++) {
            p.push();
            p.translate(0, 0, i * 10);
            p.noFill();
            p.stroke(255, 0, 255);
            p.strokeWeight(3);
            p.rotateX(p.HALF_PI);
            p.ellipse(0, 0, 20 + i * 20);
            p.pop();
          }
          p.fill(255);
          p.box(15);
          p.pop();
          // @ts-ignore
          pulsePowerupModel = p.endGeometry();
        }
      };

      let timer15Sec = 0; // For Back-to-Back powerup

      p.mouseWheel = (event: any) => {
        camDist += event.delta;
        camDist = p.constrain(camDist, 800, 4000);
        return false;
      };

      p.mouseDragged = () => {
        if (currentState === GameState.GAMEOVER) return;
        camRotY -= (p.mouseX - p.pmouseX) * 0.01;
        camRotX += (p.mouseY - p.pmouseY) * 0.01;
        camRotX = p.constrain(camRotX, -p.HALF_PI + 0.1, -0.1);
      };

      let rewardTrack: HTMLAudioElement;
      let rewardSource: MediaElementAudioSourceNode | null = null;
      let fftAnalyser: AnalyserNode | null = null;
      let currentWinScale = 1.0;

      p.setup = () => {
        p.createCanvas(p.windowWidth, p.windowHeight, p.WEBGL).parent(window.document.getElementById('game-container')!);
        uiGraphics = p.createGraphics(p.windowWidth, p.windowHeight);
        p.frameRate(60);
        for (let i = 0; i < 60; i++) weather.push(new WeatherParticle(p));
        buildModels();
        for (let i = 0; i < 500; i++) {
          stars.push(p.createVector(p.random(-4000, 4000), p.random(-4000, 4000), p.random(-8000, 2000)));
        }
        for (let i = 0; i < 50; i++) {
          vibeDust.push({
            x: p.random(-1000, 1000),
            y: p.random(-1000, 1000),
            z: p.random(-200, 800),
            offsetTime: p.random(0, 1000)
          });
        }
        rewardTrack = new Audio(shadowScoreUrl);
        rewardTrack.loop = true;
        rewardTrack.addEventListener('error', (e) => console.error('Audio Error rewardTrack:', e, rewardTrack.error));
        lobbyTrack = new Audio(lobbyScoreUrl);
        lobbyTrack.loop = true;
        lobbyTrack.addEventListener('error', (e) => console.error('Audio Error lobbyTrack:', e, lobbyTrack.error));
        setupTrack = new Audio(setupScoreUrl);
        setupTrack.loop = true;
        setupTrack.addEventListener('error', (e) => console.error('Audio Error setupTrack:', e, setupTrack.error));
        loomingTrack = new Audio(loomingScoreUrl);
        loomingTrack.loop = true;
        loomingTrack.addEventListener('error', (e) => console.error('Audio Error loomingTrack:', e, loomingTrack.error));
        finalDefenseTrack = new Audio(finalDefenseScoreUrl);
        finalDefenseTrack.loop = true;
        finalDefenseTrack.addEventListener('error', (e) => console.error('Audio Error finalDefenseTrack:', e, finalDefenseTrack.error));
        sixSoundTrack = new Audio(sixSoundUrl);
        sixSoundTrack.addEventListener('error', (e) => console.error('Audio Error sixSoundTrack:', e, sixSoundTrack.error));
        currentState = GameState.CINEMATIC;
        cinematicTimer = 0;
      };

      p.windowResized = () => {
        p.resizeCanvas(p.windowWidth, p.windowHeight);
        uiGraphics.resizeCanvas(p.windowWidth, p.windowHeight);
      };

      const handleCollisions = (vx: number, vy: number) => {
        // Corrected collision logic for MEGA-sz=240 scale
        const sz = 240;
        const d = p.dist(vx, vy, 0, 3 * sz);
        if (d < 3.5 * sz) return true; // Circle part
        if (vx > -3.5 * sz && vx < -2.5 * sz && vy > -2.5 * sz && vy < 3.5 * sz) return true; // Pillar part
        return false;
      };

      const updatePlayer = () => {
        let currentAccel = player.accel;
        if (sugarRushTimer > 0) {
          currentAccel *= 2.5;
          sugarRushTimer--;
        }
        
        // Power-up Timer Ticking
        if (player.invincibilityTimer > 0) player.invincibilityTimer--;
        if (player.multiplierTimer > 0) player.multiplierTimer--;
        if (player.hitFlash > 0) player.hitFlash--;

        // Input Buffer Snapping - processing input in draw() loop
        if (currentState === GameState.PLAY) {
          if (p.frameCount % 10 === 0 && !bossActive) {
            let passiveScore = stage;
            if (player.multiplierTimer > 0) passiveScore *= 2;
            player.score += passiveScore;
          }
          if (player.hitFlash > 0) {
            framesWithoutDamage = 0;
            backToBackTimer = 0;
          } else {
            framesWithoutDamage++;
          }
          if (framesWithoutDamage > 900) { // 15 seconds at 60fps
            backToBackTimer = 300; // 5 seconds duration
            framesWithoutDamage = 0;
            collectionEffects.push(new CollectionEffect(p, player.pos.x, player.pos.y, player.pos.z, p.color(255, 215, 0)));
          }
          if (backToBackTimer > 0) {
            backToBackTimer--;
            player.pulseActive = true;
            player.pulseRadius = 600; // Continuous beam field
          }
          
          let currentAccelMod = currentAccel * (backToBackTimer > 0 ? 2 : 1);
          if (p.keyIsDown(65) || p.keyIsDown(p.LEFT_ARROW)) player.vel.x -= currentAccelMod;
          if (p.keyIsDown(68) || p.keyIsDown(p.RIGHT_ARROW)) player.vel.x += currentAccelMod;
          if (p.keyIsDown(87) || p.keyIsDown(p.UP_ARROW)) player.vel.y -= currentAccelMod;
          if (p.keyIsDown(83) || p.keyIsDown(p.DOWN_ARROW)) player.vel.y += currentAccelMod;
        }

        player.vel.limit(player.maxSpeed);
        player.vel.mult(player.friction);
        
        // Delta Time Scaling (optional, p5's deltaTime is in ms, targeting 60fps)
        const dt = p.deltaTime / 16.667;
        player.pos.x += player.vel.x * dt;
        player.pos.y += player.vel.y * dt;

        // Bounds snapping if gourd goes too far off screen
        const distFromOrigin = p.createVector(player.pos.x, player.pos.y).mag();
        if (distFromOrigin > 2500) {
           player.pos.x = p.lerp(player.pos.x, 0, 0.05);
           player.pos.y = p.lerp(player.pos.y, 0, 0.05);
           // small visual snap effect indicator
           if (p.frameCount % 5 === 0) {
             collectionEffects.push(new CollectionEffect(p, player.pos.x, player.pos.y, player.pos.z, p.color(255, 0, 0)));
           }
        }

        player.inThe6ix = handleCollisions(player.pos.x, player.pos.y);
        if (player.inThe6ix) {
          player.vibe = p.min(100, player.vibe + 0.4);
        } else {
          // No vibe loss if invincible
          if (player.invincibilityTimer === 0) player.vibe -= 0.18;
        }
        
        heatZones.forEach(z => {
          if (p.dist(player.pos.x, player.pos.y, z.x, z.y) < z.size / 2) {
            if (player.invincibilityTimer === 0) {
                player.vibe -= 0.7;
                player.combo = 0;
                player.comboTimer = 0;
            }
          }
        });

        // Stage Progression
        if (player.score >= stageTargets[stage - 1] && stage < 5) {
          currentState = GameState.TRANSITION;
          transitionTimer = 90; // 1.5 seconds at 60fps
          stage++;
          fetchStageConfig();
          playSixSound(); // Play when stage is passed
          
          if (stage === 5) {
            bossActive = true;
            if (difficulty === 'Easy') bossHealth = 500;
            else if (difficulty === 'Hard') bossHealth = 2000;
            else bossHealth = 1000;
          }
        } else if (stage === 6 && player.score >= stageTargets[5]) {
           bossActive = false;
           currentState = GameState.TRANSITION;
           transitionTimer = 180;
           stage = 7;
           console.log('VICTORY: Transitioning via Score');
        }
        
        if (player.vibe <= 0) currentState = GameState.GAMEOVER;
      };

      const drawDifficultyHUD = () => {
        uiGraphics.clear();
        uiGraphics.background(0, 200); 

        weather.forEach(wp => {
          wp.update(p);
          wp.draw(uiGraphics);
        });

        uiGraphics.fill(255);
        uiGraphics.textAlign(p.CENTER, p.CENTER);
        uiGraphics.textSize(48);
        uiGraphics.textStyle(p.BOLD);
        uiGraphics.text("SELECT DIFFICULTY", uiGraphics.width / 2, uiGraphics.height / 2 - 150);

        const diffY = uiGraphics.height / 2;
        const diffOptions: ('Easy' | 'Normal' | 'Hard')[] = ['Easy', 'Normal', 'Hard'];
        const descriptions = ['Slower enemies, lower HP', 'The standard 6ix experience', 'Faster enemies, more HP'];
        let startDx = uiGraphics.width / 2 - 140;
        
        diffOptions.forEach((opt, idx) => {
          let dx = startDx + idx * 140;
          let isHover = p.mouseX > dx - 60 && p.mouseX < dx + 60 && p.mouseY > diffY - 40 && p.mouseY < diffY + 40;
          
          uiGraphics.push();
          uiGraphics.translate(dx, diffY);
          if (isHover) uiGraphics.scale(1.05);
          uiGraphics.rectMode(p.CENTER);
          
          if (difficulty === opt) {
            uiGraphics.fill(255, 215, 0); 
            uiGraphics.stroke(255);
            uiGraphics.strokeWeight(3);
          } else if (isHover) {
            uiGraphics.fill(80);
            uiGraphics.noStroke();
          } else {
            uiGraphics.fill(40);
            uiGraphics.noStroke();
          }
          uiGraphics.rect(0, 0, 120, 80, 12);
          
          uiGraphics.fill(difficulty === opt ? 0 : 255);
          uiGraphics.textSize(20);
          uiGraphics.textAlign(p.CENTER, p.CENTER);
          uiGraphics.textStyle(p.BOLD);
          uiGraphics.text(opt.toUpperCase(), 0, 0);
          uiGraphics.pop();
          
          if (difficulty === opt) {
            uiGraphics.fill(255, 200);
            uiGraphics.textSize(16);
            uiGraphics.textStyle(p.NORMAL);
            uiGraphics.text(descriptions[idx], uiGraphics.width / 2, diffY + 80);
          }
        });

        // "Start Game" button
        const bx = uiGraphics.width / 2;
        const by = uiGraphics.height / 2 + 150;
        const hoverStart = p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > by - 35 && p.mouseY < by + 35;
        
        uiGraphics.push();
        uiGraphics.translate(bx, by);
        if (hoverStart) uiGraphics.scale(1.06); 
        uiGraphics.rectMode(p.CENTER);
        
        if (hoverStart) {
          uiGraphics.fill(255, 30, 60);
          uiGraphics.stroke(255);
          uiGraphics.strokeWeight(3);
        } else {
          uiGraphics.fill(200, 20, 40);
          uiGraphics.stroke(255, 100);
          uiGraphics.strokeWeight(1.5);
        }
        
        uiGraphics.rect(0, 0, 260, 70, 15);
        uiGraphics.noStroke();
        uiGraphics.fill(255);
        uiGraphics.textAlign(p.CENTER, p.CENTER);
        uiGraphics.textSize(26);
        uiGraphics.textStyle(p.BOLD);
        uiGraphics.text("DEFEND THE 6IX", 0, -2);
        uiGraphics.pop();
      };

      const drawStartScreenHUD = () => {
        uiGraphics.clear();
        uiGraphics.background(0, 0); 

        // 0. Falling Weather
        uiGraphics.noStroke();
        weather.forEach(wp => {
          wp.update(p);
          wp.draw(uiGraphics);
        });
        
        // 1. Branding Title: Bold White
        uiGraphics.noStroke();
        uiGraphics.fill(255);
        uiGraphics.textAlign(p.CENTER, p.TOP);
        uiGraphics.textSize(p.width < 600 ? 32 : 54);
        uiGraphics.textFont('sans-serif');
        uiGraphics.textStyle(p.BOLD);
        uiGraphics.text("CERTIFIED LOVER GOURD", uiGraphics.width / 2, 30);

        // 2. Instructions: Centered in the middle space
        uiGraphics.push();
        uiGraphics.textSize(18);
        uiGraphics.textStyle(p.NORMAL);
        uiGraphics.fill(255, 200);
        uiGraphics.textAlign(p.CENTER, p.CENTER);
        uiGraphics.text("HOW TO PLAY\n\nWASD TO SLIDE | SPACE TO PULSE\nZ/X ZOOM | Q/E ORBIT | P PAUSE", uiGraphics.width / 2, uiGraphics.height / 2 - 20);

        // Sub-instructions
        uiGraphics.textSize(14);
        uiGraphics.fill(30, 150, 255, 200);
        uiGraphics.text("STAY ON THE 6IX TO REGENERATE VIBE", uiGraphics.width / 2, uiGraphics.height / 2 + 35);
        uiGraphics.fill(180, 140, 0, 200);
        uiGraphics.text("DODGE THE OPPS & THEIR PROJECTILES", uiGraphics.width / 2, uiGraphics.height / 2 + 65);
        uiGraphics.pop();

        // 3. The Button: Lowered more towards the bottom (Lowered to height - 42)
        const bx = uiGraphics.width / 2;
        const by = uiGraphics.height - 42;
        const hover = p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > by - 35 && p.mouseY < by + 35;
        
        uiGraphics.push();
        uiGraphics.translate(bx, by);
        if (hover) uiGraphics.scale(1.06); 
        uiGraphics.rectMode(p.CENTER);
        
        // Vibrant Red Color + Hover Transition
        if (hover) {
          uiGraphics.fill(255, 30, 60); // Brighter red
          uiGraphics.stroke(255); // White border on hover
          uiGraphics.strokeWeight(3);
        } else {
          uiGraphics.fill(200, 20, 40); // Canadian Red
          uiGraphics.stroke(255, 100);
          uiGraphics.strokeWeight(1.5);
        }
        
        uiGraphics.rect(0, 0, 260, 70, 15); // Slightly more rounded
        uiGraphics.noStroke();
        uiGraphics.fill(255);
        uiGraphics.textAlign(p.CENTER, p.CENTER);
        uiGraphics.textSize(22);
        uiGraphics.textStyle(p.BOLD);
        uiGraphics.text("SELECT DIFFICULTY", 0, -2);
        uiGraphics.pop();

        // 4. Direction Signs
        uiGraphics.push();
        uiGraphics.rectMode(p.CENTER);
        
        // Weston Road Sign
        uiGraphics.push();
        uiGraphics.translate(120, p.height - 40);
        // post
        uiGraphics.fill(100);
        uiGraphics.noStroke();
        uiGraphics.rect(0, 50, 10, 100);
        // sign
        uiGraphics.fill(20, 90, 40); // Dark Green
        uiGraphics.stroke(255);
        uiGraphics.strokeWeight(3);
        uiGraphics.rect(0, 0, 220, 50, 5);
        uiGraphics.noStroke();
        uiGraphics.fill(255);
        uiGraphics.textSize(20);
        uiGraphics.textAlign(p.CENTER, p.CENTER);
        uiGraphics.textStyle(p.BOLD);
        uiGraphics.text("⬅ WESTON RD", 0, 0);
        uiGraphics.pop();

        // Crenshaw Boulevard Sign
        uiGraphics.push();
        uiGraphics.translate(p.width - 140, p.height - 40);
        // post
        uiGraphics.fill(100);
        uiGraphics.noStroke();
        uiGraphics.rect(0, 50, 10, 100);
        // sign
        uiGraphics.fill(20, 90, 40); // Dark Green
        uiGraphics.stroke(255);
        uiGraphics.strokeWeight(3);
        uiGraphics.rect(0, 0, 260, 50, 5);
        uiGraphics.noStroke();
        uiGraphics.fill(255);
        uiGraphics.textSize(20);
        uiGraphics.textAlign(p.CENTER, p.CENTER);
        uiGraphics.textStyle(p.BOLD);
        uiGraphics.text("CRENSHAW BLVD ➡", 0, 0);
        uiGraphics.pop();

        uiGraphics.pop();

        // 5. Subtle background swirls (Canadian Red & White)
        uiGraphics.noFill();
        uiGraphics.strokeWeight(1.5);
        for (let i = 0; i < 8; i++) {
          if (i % 2 === 0) {
            uiGraphics.stroke(255, 0, 0, 45); // Red
          } else {
            uiGraphics.stroke(255, 255, 255, 45); // White
          }
          uiGraphics.beginShape();
          const startX = (i * 300 + p.frameCount * 0.5) % (uiGraphics.width + 600) - 300;
          for (let j = 0; j < 6; j++) {
            uiGraphics.vertex(startX + j * 80, 250 + p.sin(p.frameCount * 0.02 + i + j * 0.4) * 100 + i * 50);
          }
          uiGraphics.endShape();
        }

        // --- Render HUD to Screen ---
        p.push();
        p.noLights();
        p.camera(0, 0, 800, 0, 0, 0, 0, 1, 0); // Explicitly reset camera view
        p.resetMatrix();
        p.ortho(-p.width/2, p.width/2, -p.height/2, p.height/2, -1000, 1000);
        
        // Disable depth testing for clear overlay
        // @ts-ignore
        const gl = p._renderer?.drawingContext;
        if (gl) gl.disable(gl.DEPTH_TEST);

        p.imageMode(p.CENTER);
        p.image(uiGraphics, 0, 0);

        if (gl) gl.enable(gl.DEPTH_TEST);
        p.pop();
      };

      const drawGameplayHUD = () => {
        uiGraphics.clear();
        uiGraphics.textFont('sans-serif');

        // Vibe Bar
        uiGraphics.noStroke();
        uiGraphics.fill(0, 200);
        uiGraphics.rect(15, 15, 220, 80, 10);
        uiGraphics.fill(40);
        uiGraphics.rect(20, 25, 210, 30, 4);
        const vibeWidth = p.map(p.max(0, player.vibe), 0, 100, 0, 210);
        
        // Low Vibe Pulse Effect
        if (player.vibe < 20) {
          const warnPulse = p.abs(p.sin(p.frameCount * 0.15)) * 150;
          uiGraphics.fill(255, warnPulse, warnPulse);
        } else {
          uiGraphics.fill(0, 255, 255);
        }
        
        uiGraphics.rect(20, 25, vibeWidth, 30, 4);
        uiGraphics.fill(255);
        uiGraphics.textSize(14);
        uiGraphics.textAlign(p.LEFT);
        uiGraphics.textStyle(p.BOLD);
        uiGraphics.text(`VIBE: ${p.floor(player.vibe)}%`, 20, 75);

        // Update displayScore
        player.displayScore = p.lerp(player.displayScore, player.score, 0.2);

        // Score (Top Right)
        uiGraphics.textAlign(p.RIGHT);
        uiGraphics.fill(0, 200);
        uiGraphics.rect(p.width - 260, 15, 245, 140, 10);
        
        uiGraphics.push();
        uiGraphics.translate(p.width - 30, 70);
        if (player.scoreBumpTimer > 0) {
          player.scoreBumpTimer--;
          uiGraphics.scale(1.0 + player.scoreBumpTimer * 0.02);
          uiGraphics.fill(255, 215, 0); // Gold
        } else {
          uiGraphics.fill(255); // Default White
        }
        uiGraphics.textSize(48);
        uiGraphics.textStyle(p.BOLD);
        uiGraphics.text(p.floor(player.displayScore), 0, 0);
        uiGraphics.pop();
        
        uiGraphics.fill(255);
        uiGraphics.textSize(16);
        uiGraphics.textStyle(p.NORMAL);
        uiGraphics.text("CULTURAL IMPACT", p.width - 30, 100);
        uiGraphics.fill(200);
        if (stage === 5) {
           uiGraphics.text(`STAGE ${stage} • DEFEAT THE OPP`, p.width - 30, 125);
        } else {
           uiGraphics.text(`STAGE ${stage} • GOAL: ${stageTargets[stage-1]}`, p.width - 30, 125);
        }
        
        if (player.comboTimer > 0) {
           player.comboTimer--;
           uiGraphics.push();
           uiGraphics.translate(p.width - 30, 160);
           
           // Shake combo if it's high!
           if (player.combo > 5) {
              uiGraphics.translate(p.random(-2, 2), p.random(-2, 2));
           }

           uiGraphics.fill(0, 200);
           // Expanding rect based on text
           uiGraphics.rect(-100, -25, 110, 35, 5); 

           uiGraphics.fill(255, p.map(player.comboTimer, 0, 30, 0, 255));
           uiGraphics.textSize(24);
           uiGraphics.textStyle(p.BOLD);
           uiGraphics.text(`COMBO x${player.combo}`, -10, 0);
           uiGraphics.pop();
        } else {
           player.combo = 0; // Reset combo if timer runs out
        }

        // Special States
        let statusY = player.comboTimer > 0 ? 200 : 170;
        if (sugarRushTimer > 0) {
          uiGraphics.textAlign(p.RIGHT);
          uiGraphics.fill(255, 100, 0);
          uiGraphics.text(`SUGAR RUSH! [${Math.ceil(sugarRushTimer / 60)}s]`, p.width - 30, statusY);
          statusY += 25;
        }
        if (player.shieldActive) {
          uiGraphics.textAlign(p.RIGHT);
          uiGraphics.fill(0, 255, 100);
          uiGraphics.text("SHIELD ACTIVE", p.width - 30, statusY);
          statusY += 25;
        }
        if (player.invincibilityTimer > 0) {
          uiGraphics.textAlign(p.RIGHT);
          uiGraphics.fill(255, 215, 0);
          uiGraphics.text(`INVINCIBLE! [${Math.ceil(player.invincibilityTimer / 60)}s]`, p.width - 30, statusY);
          statusY += 25;
        }

        if (bossActive) {
          uiGraphics.fill(0, 200);
          uiGraphics.rect(p.width / 2 - 200, p.height - 80, 400, 60, 10);
          uiGraphics.fill(40);
          uiGraphics.rect(p.width / 2 - 190, p.height - 50, 380, 20, 5);
          uiGraphics.fill(220, 20, 60);
          const bhw = p.map(p.max(0, bossHealth), 0, maxBossHealth, 0, 380);
          uiGraphics.rect(p.width / 2 - 190, p.height - 50, bhw, 20, 5);
          uiGraphics.textAlign(p.CENTER);
          uiGraphics.fill(255);
          uiGraphics.textSize(18);
          uiGraphics.textStyle(p.BOLD);
          uiGraphics.text("THE OPPOSITION", p.width / 2, p.height - 60);
        }

        // --- PAUSE TEXT ---
        if (currentState === GameState.PAUSE) {
          uiGraphics.push();
          uiGraphics.fill(0, 180);
          uiGraphics.rect(0, 0, uiGraphics.width, uiGraphics.height);
          
          uiGraphics.textAlign(p.CENTER, p.CENTER);
          uiGraphics.fill(255);
          uiGraphics.textSize(80);
          uiGraphics.textStyle(p.BOLD);
          uiGraphics.text("PAUSED", uiGraphics.width / 2, uiGraphics.height / 2 - 40);
          
          uiGraphics.textSize(24);
          uiGraphics.textStyle(p.NORMAL);
          uiGraphics.fill(255, 200);
          uiGraphics.text("PRESS P TO RESUME", uiGraphics.width / 2, uiGraphics.height / 2 + 50);
          uiGraphics.pop();
        }

        // --- TRANSITION TEXT ---
        if (currentState === GameState.TRANSITION) {
          uiGraphics.push();
          uiGraphics.fill(0, 210);
          uiGraphics.rect(0, 0, uiGraphics.width, uiGraphics.height);
          
          uiGraphics.textAlign(p.CENTER, p.CENTER);
          uiGraphics.fill(255);
          uiGraphics.textSize(32);
          uiGraphics.textStyle(p.BOLD);

          if (stage === 7) {
            uiGraphics.text("BOSS DEFEATED", uiGraphics.width / 2, uiGraphics.height / 2 - 100);
            uiGraphics.textSize(80);
            uiGraphics.fill(0, 255, 150);
            uiGraphics.text("VICTORY SECURED", uiGraphics.width / 2, uiGraphics.height / 2);
          } else {
            uiGraphics.text("STAGE CLEAR", uiGraphics.width / 2, uiGraphics.height / 2 - 100);
            uiGraphics.textSize(110);
            uiGraphics.fill(0, 255, 255); // Cyan color for Drake theme
            const vibePulse = 1.0 + p.sin(p.frameCount * 0.1) * 0.05;
            uiGraphics.push();
            uiGraphics.translate(uiGraphics.width / 2, uiGraphics.height / 2);
            uiGraphics.scale(vibePulse);
            uiGraphics.text(`STAGE ${stage}`, 0, 0);
            uiGraphics.pop();
            
            uiGraphics.textSize(28);
            uiGraphics.fill(255, 180);
            uiGraphics.textStyle(p.NORMAL);
            uiGraphics.text("GET READY", uiGraphics.width / 2, uiGraphics.height / 2 + 100);
          }
          uiGraphics.pop();

          transitionTimer--;
          if (transitionTimer <= 0) {
            if (stage === 7) {
               currentState = GameState.WIN;
            } else {
               currentState = GameState.PLAY;
            }
          }
        }

        // Overlay onto main canvas
        p.push();
        p.noLights();
        p.camera(0, 0, 800, 0, 0, 0, 0, 1, 0); // CRITICAL: Reset camera for 2D overlay
        p.resetMatrix();
        p.ortho(-p.width/2, p.width/2, -p.height/2, p.height/2, -1000, 1000);
        
        // @ts-ignore
        const gl = p._renderer?.drawingContext;
        if (gl) gl.disable(gl.DEPTH_TEST);

        p.imageMode(p.CENTER);
        p.image(uiGraphics, 0, 0);

        if (gl) gl.enable(gl.DEPTH_TEST);
        p.pop();
      };

      const drawStartScreen3D = () => {
        p.background(10, 5, 25); 
        p.lights();
        p.ambientLight(150);
        p.directionalLight(255, 255, 255, 0.5, 1, -0.5);
        
        // Adjust spacing to contain icons inside the display, avoiding title (bottom)
        const spacingX = p.width * 0.3;
        const spacingY = p.height * 0.18;
        p.ortho(-p.width/2, p.width/2, -p.height/2, p.height/2, -2000, 2000);
        
        let camZ = 1000;
        if (currentState === GameState.START_TRANSITION) {
          camZ = p.map(transitionTimer, 30, 0, 1000, -500);
        }
        // Slightly lower camera center to push grid down from Title
        p.camera(0, 40, camZ, 0, 40, 0, 0, 1, 0);
        
        const models = [
          hoodModel, drumModel, capModel,
          umbrellaModel, suitModel, runwayModel,
          bottleModel, playerModel, gloveModel,
          crownModel, hoodModel, drumModel
        ];

        const fallbacks = [
          drawHood, drawDrum, drawCap,
          drawUmbrella, drawSuit, drawRunway,
          drawBottle, drawPlayer, drawGlove,
          drawCrown, drawHood, drawDrum
        ];

        for (let i = 0; i < 12; i++) {
          const col = i % 3;
          const row = p.floor(i / 3);
          
          if (col === 1 && (row === 1 || row === 2)) continue;

          let cx = (col - 1) * spacingX;
          let cy = (row - 1.5) * spacingY + 60; // Added +60 offset to push icons lower
          
          p.push();
          p.translate(cx, cy, 0);
          
          let hoverDist = p.dist(p.mouseX, p.mouseY, cx + p.width/2, cy + p.height/2 - 40);
          let hoverRot = 0;
          if (hoverDist < 80) {
            hoverRot = p.frameCount * 0.15;
            p.emissiveMaterial(80, 20, 20); // Glow
          }
          
          p.rotateY(p.frameCount * 0.04 + i + hoverRot);
          p.rotateX(p.frameCount * 0.02);
          
          // Enhanced scale for icons as requested
          const iconBaseScale = 2.2 * p.max(0.6, p.min(p.width, p.height) / 900);
          p.scale(iconBaseScale);
          
          p.stroke(0);
          p.strokeWeight(1);
          p.specularMaterial(255);

          const modelToDraw = models[i];
          if (modelToDraw) {
            p.model(modelToDraw);
          } else {
            fallbacks[i]();
          }
          p.pop();
        }
      };

      p.draw = () => {
        updateMusic();
        
        // Cursor Feedback for Buttons
        let overAnyButton = false;
        if (currentState === GameState.START) {
          const bx = p.width / 2;
          const by = p.height - 42;
          if (p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > by - 35 && p.mouseY < by + 35) {
            overAnyButton = true;
          }
        } else if (currentState === GameState.GAMEOVER) {
          const bx = p.width / 2;
          const byRetry = p.height / 2 + 90;
          const byMenu = p.height / 2 + 160;
          if (p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > byRetry - 25 && p.mouseY < byRetry + 25) {
            overAnyButton = true;
          } else if (p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > byMenu - 25 && p.mouseY < byMenu + 25) {
            overAnyButton = true;
          }
        } else if (currentState === GameState.DIFFICULTY) {
          const diffY = p.height / 2;
          let startDx = p.width / 2 - 140;
          for (let idx = 0; idx < 3; idx++) {
            let dx = startDx + idx * 140;
            if (p.mouseX > dx - 60 && p.mouseX < dx + 60 && p.mouseY > diffY - 40 && p.mouseY < diffY + 40) {
              overAnyButton = true;
            }
          }
          const bx = p.width / 2;
          const by = p.height / 2 + 150;
          if (p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > by - 35 && p.mouseY < by + 35) {
            overAnyButton = true;
          }
        }

        if (overAnyButton) {
          p.cursor(p.HAND);
        } else {
          p.cursor(p.ARROW);
        }

        if (currentState === GameState.CINEMATIC) {
           cinematicTimer++;
           p.background(10, 5, 25);
           
           p.push();
           let camZ = p.map(cinematicTimer, 0, 600, 2500, 800);
           p.camera(p.sin(cinematicTimer * 0.005) * 600, 600 - cinematicTimer * 0.5, camZ, 0, -200, 0, 0, 1, 0);
           p.directionalLight(255, 200, 255, 0.5, 1, -0.5);
           p.ambientLight(150);
           
           // Quick loop to draw CN Tower aesthetic
           p.push();
           p.translate(0, 0, -500);
           p.fill(20, 20, 30);
           p.cylinder(60, 2400); // CN tower base
           p.translate(0, -900, 0);
           p.fill(100, 100, 150);
           p.sphere(180); // CN tower pod
           p.pop();
           p.pop();

           uiGraphics.clear();
           uiGraphics.fill(255);
           uiGraphics.textAlign(p.CENTER, p.CENTER);
           uiGraphics.textSize(48);
           uiGraphics.textFont('sans-serif');
           uiGraphics.textStyle(p.BOLD);

           let alpha = 0;
           let textMsg = "";

           if (cinematicTimer < 200) {
               textMsg = "THE YEAR IS 2024...";
               alpha = p.map(cinematicTimer, 0, 60, 0, 255);
               if (cinematicTimer > 140) alpha = p.map(cinematicTimer, 140, 200, 255, 0);
           } else if (cinematicTimer < 400) {
               textMsg = "THE GOURD HAS AWAKENED...";
               alpha = p.map(cinematicTimer, 200, 260, 0, 255);
               if (cinematicTimer > 340) alpha = p.map(cinematicTimer, 340, 400, 255, 0);
           } else if (cinematicTimer < 600) {
               textMsg = "DEFEND THE 6IX.";
               alpha = p.map(cinematicTimer, 400, 460, 0, 255);
               if (cinematicTimer > 540) alpha = p.map(cinematicTimer, 540, 600, 255, 0);
           } else {
               currentState = GameState.START;
           }

           if (textMsg) {
               uiGraphics.fill(255, p.constrain(alpha, 0, 255));
               uiGraphics.text(textMsg, uiGraphics.width / 2, uiGraphics.height / 2);
           }

           uiGraphics.fill(150, 150);
           uiGraphics.textSize(16);
           uiGraphics.text("PRESS ANY KEY OR CLICK TO SKIP", uiGraphics.width / 2, uiGraphics.height - 40);

           p.resetMatrix();
           p.ortho(-p.width/2, p.width/2, -p.height/2, p.height/2, -1000, 1000);
           const gl = (p as any)._renderer?.drawingContext;
           if (gl) gl.disable(gl.DEPTH_TEST);
           p.imageMode(p.CENTER);
           p.image(uiGraphics, 0, 0);
           if (gl) gl.enable(gl.DEPTH_TEST);
           return;
        }

        if (currentState === GameState.START) {
          drawStartScreen3D();
          drawStartScreenHUD();
          return;
        }

        if (currentState === GameState.DIFFICULTY) {
          drawStartScreen3D(); // Keep background running
          drawDifficultyHUD();
          
          p.resetMatrix();
          p.ortho(-p.width/2, p.width/2, -p.height/2, p.height/2, -1000, 1000);
          // @ts-ignore
          const gl = p._renderer?.drawingContext;
          if (gl) gl.disable(gl.DEPTH_TEST);
          p.imageMode(p.CENTER);
          p.image(uiGraphics, 0, 0);
          if (gl) gl.enable(gl.DEPTH_TEST);
          return;
        }

        if (currentState === GameState.START_TRANSITION) {
          drawStartScreen3D(); // Draw the cinematic zoom
          transitionTimer--;
          if (transitionTimer <= 0) {
            currentState = GameState.PLAY;
            player.vibe = 100;
            player.score = 0;
            player.displayScore = 0;
            player.invincibilityTimer = 0;
            player.multiplierTimer = 0;
            player.shieldActive = false;
          }
          return;
        }

        if (currentState === GameState.GAMEOVER) {
          uiGraphics.clear();
          uiGraphics.background(0, 150);
          uiGraphics.fill(255);
          uiGraphics.stroke(0);
          uiGraphics.strokeWeight(4);
          uiGraphics.textAlign(p.CENTER, p.CENTER);
          uiGraphics.textSize(56);
          uiGraphics.text("WASHED", p.width / 2, p.height / 2 - 50);
          uiGraphics.textSize(24);
          uiGraphics.noStroke();
          uiGraphics.text(`FINAL IMPACT: ${p.floor(player.score)}`, p.width / 2, p.height / 2 + 20);
          
          let bx = uiGraphics.width / 2;
          let byRetry = uiGraphics.height / 2 + 90;
          let byMenu = uiGraphics.height / 2 + 160;

          let hoverRetry = p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > byRetry - 25 && p.mouseY < byRetry + 25;
          uiGraphics.push();
          uiGraphics.translate(bx, byRetry);
          if (hoverRetry) uiGraphics.scale(1.05);
          uiGraphics.fill(hoverRetry ? p.color(255, 215, 0) : p.color(200, 160, 0));
          uiGraphics.rectMode(p.CENTER);
          uiGraphics.rect(0, 0, 260, 50, 10);
          uiGraphics.fill(0);
          uiGraphics.textSize(22);
          uiGraphics.textStyle(p.BOLD);
          uiGraphics.text("RETRY", 0, 0);
          uiGraphics.pop();

          let hoverMenu = p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > byMenu - 25 && p.mouseY < byMenu + 25;
          uiGraphics.push();
          uiGraphics.translate(bx, byMenu);
          if (hoverMenu) uiGraphics.scale(1.05);
          uiGraphics.fill(hoverMenu ? p.color(80) : p.color(40));
          uiGraphics.rectMode(p.CENTER);
          uiGraphics.rect(0, 0, 260, 50, 10);
          uiGraphics.fill(255);
          uiGraphics.textSize(22);
          uiGraphics.textStyle(p.BOLD);
          uiGraphics.text("MAIN MENU", 0, 0);
          uiGraphics.pop();
          
          p.push();
          p.noLights();
          p.camera(0, 0, 800, 0, 0, 0, 0, 1, 0);
          p.resetMatrix();
          p.ortho(-p.width/2, p.width/2, -p.height/2, p.height/2, -1000, 1000);
          p.imageMode(p.CENTER);
          p.image(uiGraphics, 0, 0);
          p.pop();
          return;
        }

        if (currentState === GameState.PAUSE) {
          // Keep drawing the scene but overlay pause
          // Actually we call draw loop so we need to continue drawing the world
        }

        // scene
        p.background(10, 5, 25);
        
        // Advanced Perspective for Specking/Looming effect
        p.perspective(p.PI / 3, p.width / p.height, 0.1, 15000);
        
        if (stage === 5) {
          screenShake = p.lerp(screenShake, p.sin(p.frameCount * 0.4) * 8, 0.2);
          p.translate(screenShake, screenShake, 0);
        }

        // DYNAMIC ENVIRONMENT (Stage Shift based on Z offset)
        // usbZOffset ranges from -5000 (stage 1) to -550 (stage 5)
        const lightRatio = p.constrain(p.map(usbZOffset, -5000, -550, 0, 1), 0, 1);
        
        // Deep blue to high-tension purple/red
        const ambR = p.lerp(100, 200, lightRatio);
        const ambG = p.lerp(100, 50, lightRatio);
        const ambB = p.lerp(150, 50, lightRatio);
        p.ambientLight(ambR, ambG, ambB);
        
        const dirR = p.lerp(120, 255, lightRatio);
        const dirG = p.lerp(130, 80, lightRatio);
        const dirB = p.lerp(180, 50, lightRatio);
        p.directionalLight(dirR, dirG, dirB, 0.2, 1, -1);
        
        p.pointLight(255, 255, 255, player.pos.x, player.pos.y, 250); // Stronger light on gourd

        // Continuous Camera Check
        if (p.mouseIsPressed || p.keyIsDown(90) || p.keyIsDown(88) || p.keyIsDown(81) || p.keyIsDown(69)) {
          // Keyboard: Z (90) = zoom+, X (88) = zoom-, Q (81) = orbitL, E (69) = orbitR
          if (p.keyIsDown(90)) camDist -= 20;
          if (p.keyIsDown(88)) camDist += 20;
          if (p.keyIsDown(81)) camRotY += 0.03;
          if (p.keyIsDown(69)) camRotY -= 0.03;
          camDist = p.constrain(camDist, 800, 4000);
          camRotX = p.constrain(camRotX, -p.HALF_PI + 0.1, -0.1);
        }

        // PERSPECTIVE CAMERA: Pull back for the mega-scale structures
        p.perspective(p.PI / 3, p.width / p.height, 1, 15000);
        
        let bassEnergy = 0;
        let trebleEnergy = 0;
        let midEnergy = 0;

        if (currentState === GameState.WIN && fftAnalyser && rewardTrack && !rewardTrack.paused) {
           const data = new Uint8Array(fftAnalyser.frequencyBinCount);
           fftAnalyser.getByteFrequencyData(data);
           bassEnergy = (data[0] + data[1] + data[2]) / 3;
           midEnergy = (data[10] + data[20]) / 2;
           trebleEnergy = (data[100] + data[120]) / 2;
        }

        const targetScaleBasedOnBass = 1.0 + (bassEnergy / 255.0) * 0.2; 
        currentWinScale = p.lerp(currentWinScale, targetScaleBasedOnBass, 0.2);

        let cx = camDist * p.sin(camRotY) * p.cos(camRotX);
        let cy = camDist * p.sin(camRotX);
        let cz = camDist * p.cos(camRotY) * p.cos(camRotX);
        
        // Follow player slightly with camera target
        let targetX = p.lerp(0, player.pos.x, 0.2);
        let targetY = p.lerp(0, player.pos.y, 0.2);

        if (currentState === GameState.WIN) {
           // Music video concert camera
           camRotY += 0.005;
           cx = 1500 * p.sin(camRotY);
           cz = 1500 * p.cos(camRotY);
           cy = -500 + p.sin(p.frameCount * 0.01) * 300;
           targetX = 0; targetY = 0;
        }
        
        // COMBAT FEEDBACK (Vibe Shake)
        let currentShake = screenShake;
        if (player.vibe < 20) {
          currentShake = p.max(currentShake, 2); // Constant shake in emergency
        }
        
        let camOffsetX = p.random(-currentShake, currentShake);
        let camOffsetY = p.random(-currentShake, currentShake);
        
        p.camera(cx + targetX + camOffsetX, cy + targetY + camOffsetY, cz + 200, targetX, targetY, -400, 0, 1, 0); 

        p.push();
        // Parallax Effect
        p.rotateY(p.map(player.pos.x, -500, 500, -0.05, 0.05));
        p.rotateX(p.map(player.pos.y, -500, 500, -0.05, 0.05));
        
        p.fill(255);
        p.noStroke();
        stars.forEach(s => {
          if (stage === 6 && currentState === GameState.PLAY) {
             s.z += 80; // hyper space!
             if (s.z > 2000) {
               s.z = -8000;
               s.x = p.random(-4000, 4000);
               s.y = p.random(-4000, 4000);
             }
          }
          p.push();
          p.translate(s.x, s.y, s.z);
          // Treble map to stars brightness
          if (currentState === GameState.WIN && trebleEnergy > 100) {
             p.fill(255, 255, 255, p.map(trebleEnergy, 100, 255, 150, 255));
             p.box(4 + (trebleEnergy/255)*4); 
          } else {
             p.box(4); // small white voxel
          }
          p.pop();
        });
        p.pop();
        
        // Vibe Dust
        p.push();
        if (currentState === GameState.WIN) {
           p.fill(218, 165, 32, 200 + (trebleEnergy/255)*55); // Gold Dust reaction
        } else {
           p.fill(255, 230, 50, 150); // Vibe Dust
        }
        p.noStroke();
        vibeDust.forEach(vd => {
          let yOffset = p.sin((p.frameCount + vd.offsetTime) * 0.02) * 50;
          vd.z += 0.5; // Drift upwards (towards camera since Z goes up in our space)
          if(vd.z > 800) vd.z = -200;
          
          p.push();
          p.translate(vd.x, vd.y + yOffset, vd.z);
          if (currentState === GameState.WIN && trebleEnergy > 100) {
             p.box(6 + (trebleEnergy/255)*4);
          } else {
             p.box(6);
          }
          p.pop();
        });
        p.pop();

        // Sign
        if (signModel) {
          p.push(); p.translate(1500, 0, -1200); p.rotateY(-p.PI/6); p.model(signModel); p.pop();
        }

        // US Landmass: Stage 1 at -5000, Stage 5 at -550 (Looming effect)
        usbTargetZ = p.map(stage, 1, 5, -5000, -550);
        usbZOffset = p.lerp(usbZOffset, usbTargetZ, 0.02);

        if (currentState !== GameState.PLAY && currentState !== GameState.PAUSE) {
          usbZOffset = -5000;
        }

        if (currentState !== GameState.PAUSE && currentState !== GameState.TRANSITION) {
          if (stage < 6) {
            p.push();
            p.translate(0, 50, 0);
            p.specularMaterial(255); 
            p.shininess(50);
            if (sixModel) { 
              p.model(sixModel); 
            } else {
              draw6ix();
            }
            p.pop();
          }


          // Floating Texts
            for (let i = floatingTexts.length - 1; i >= 0; i--) {
              let ft = floatingTexts[i];
              p.push();
              p.translate(ft.x, ft.y, ft.z + (ft.maxLife - ft.life) * 2);
              p.rotateX(-camRotX); p.rotateY(-camRotY);
              p.fill(p.red(ft.color), p.green(ft.color), p.blue(ft.color), p.map(ft.life, 0, 20, 0, 255));
              p.noStroke();
              p.text(ft.text, 0, 0);
              p.pop();
              ft.life--;
              if (ft.life <= 0) floatingTexts.splice(i, 1);
            }
            
            // Collection Effects
            for (let i = collectionEffects.length - 1; i >= 0; i--) {
              collectionEffects[i].update();
              collectionEffects[i].draw(p);
              if (collectionEffects[i].life <= 0) collectionEffects.splice(i, 1);
            }

          if (stage < 6) {
            p.push();
            p.translate(0, 0, usbZOffset); 
            p.noStroke();
            p.fill(20, 20, 20);
            p.ambientMaterial(40);
            if (usbModel) { 
              p.model(usbModel); 
            } else {
              drawUSB();
            }
            p.pop();
          }

          updatePlayer();
          
          // Gourd Hover-Physics (z-axis is "up" in this game's world transform)
          const hoverZ = p.sin(p.frameCount * 0.1) * 15;
          const playerHeight = 145; // sz/2 is 120. Plus base offset.
          
          // Sugar Rush Trail Particles
          if (sugarRushTimer > 0) {
            sugarParticles.push({
              pos: p.createVector(player.pos.x + p.random(-10, 10), player.pos.y + p.random(-10, 10), playerHeight + hoverZ),
              life: 20
            });
          }
          for (let i = sugarParticles.length - 1; i >= 0; i--) {
            let sp = sugarParticles[i];
            sp.life--;
            p.push();
            p.translate(sp.pos.x, sp.pos.y, sp.pos.z);
            p.fill(255, 165, 0, p.map(sp.life, 0, 20, 0, 200));
            p.noStroke();
            p.box(p.map(sp.life, 0, 20, 2, 10));
            p.pop();
            if (sp.life <= 0) sugarParticles.splice(i, 1);
          }

          // Update & Render Enemy Sub-Projectiles
          for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
            let ep = enemyProjectiles[i];
            ep.pos.add(ep.vel);

            // Refined Trajectory Variation for later stages (Curving)
            if (ep.curve !== 0) {
              const age = p.frameCount - ep.startTime;
              // Curving force: apply a force perpendicular to velocity
              const curveForce = p.createVector(-ep.vel.y, ep.vel.x).normalize();
              // The curve strength varies over time (spiral-ish or oscillating)
              curveForce.mult(p.sin(age * 0.05) * ep.curve * (stage * 0.5));
              ep.pos.add(curveForce);
            }

            // Pulse Interaction with Enemy Projectiles
            if (player.pulseActive && ep.type !== 'reflected_boss_voxel' && ep.type !== 'reflected_projectile') {
              const pd = p.dist(player.pulseOrigin.x, player.pulseOrigin.y, ep.pos.x, ep.pos.y);
              const pulseOuter = player.pulseRadius / 2;
              const pulseInner = pulseOuter - 60;
              if (pd < pulseOuter && pd > pulseInner) {
                if (ep.type === 'boss_voxel') {
                  // Reflect towards boss
                  ep.type = 'reflected_boss_voxel';
                  let flyVel = p.createVector(bossPos.x - ep.pos.x, bossPos.y - ep.pos.y, bossPos.z - ep.pos.z).normalize().mult(100);
                  ep.vel = flyVel;
                  ep.life += 100; // extend life so it reaches boss
                } else {
                  ep.type = 'reflected_projectile';
                  let flyVel = ep.vel.copy().mult(-1).normalize().mult(150);
                  flyVel.z = p.abs(flyVel.z) + 100;
                  ep.vel = flyVel;
                  ep.life += 100;
                  
                  player.combo++;
                  player.comboTimer = 180;
                  let scoreGain = 40 * stage;
                  if (player.multiplierTimer > 0) scoreGain *= 2;
                  scoreGain *= Math.max(1, Math.floor(player.combo / 2));
                  player.score += scoreGain;
                  player.scoreBumpTimer = 15;
                  floatingTexts.push({ x: ep.pos.x, y: ep.pos.y, z: ep.pos.z, text: `+${scoreGain} IMPACT`, life: 60, maxLife: 60, color: p.color(0, 255, 255) });
                  playSynthesizerSound('impact');
                }
              }
            }

            const distFromCenter = p.createVector(ep.pos.x, ep.pos.y).mag();
            // Collision with the 6IX Platform
            if (distFromCenter < 240 && ep.pos.z < 100) {
              player.vibe -= 1.5 + (stage * 0.5); // Projectiles damage the vibe
              player.combo = 0; // Break combo
              player.comboTimer = 0;
              enemyProjectiles.splice(i, 1);
              continue;
            }

            ep.life--;
            
            p.push();
            p.translate(ep.pos.x, ep.pos.y, ep.pos.z);
            if (ep.type === 'hood') {
              p.fill(220, 0, 0, 200); p.box(12);
            } else if (ep.type === 'drum') {
              p.noFill(); p.stroke(255, 215, 0, (ep.life / 150) * 255); 
              p.strokeWeight(4); 
              p.rotateX(p.PI/2);
              const ringSize = (150 - ep.life) * 4;
              p.ellipse(0, 0, ringSize);
              p.strokeWeight(1);
              p.ellipse(0, 0, ringSize * 0.7);
            } else if (ep.type === 'bottle') {
              p.fill(0, 255, 0, 180); p.sphere(8);
            } else if (ep.type === 'glove') {
              p.fill(255); p.box(18, 12, 12);
            } else if (ep.type === 'boss_voxel') {
              p.fill(255, 0, 0); p.box(16);
            } else if (ep.type === 'reflected_boss_voxel') {
              p.fill(255, 215, 0); p.box(16); // Gold when reflected
            } else {
              p.fill(255, 150); p.sphere(5);
            }
            p.pop();

            // Reflected Boss Voxel Collision with Boss
             if (ep.type === 'reflected_boss_voxel' && bossActive) {
                let bossDist = p.dist(ep.pos.x, ep.pos.y, ep.pos.z, bossPos.x, bossPos.y, bossPos.z);
                if (bossDist < 150) { // Slightly larger detection radius for shield
                  let bossShielded = currentStageConfig?.bossBehaviors.includes('defensive_shield') && p.frameCount % 300 < 100;
                  if (bossShielded) {
                     floatingTexts.push({ x: bossPos.x, y: bossPos.y, z: bossPos.z, text: `BLOCKED`, life: 60, maxLife: 60, color: p.color(0, 200, 255) });
                     enemyProjectiles.splice(i, 1);
                     continue;
                  } else if (bossDist < 120) {
                    bossHealth -= 150;
                    bossHitFlash = 15;
                    player.combo += 5;
                    player.comboTimer = 240;
                    let bossHitScore = 1500;
                    if (player.multiplierTimer > 0) bossHitScore *= 2;
                    bossHitScore *= Math.max(1, Math.floor(player.combo / 4));
                    player.score += bossHitScore;
                    floatingTexts.push({ x: ep.pos.x, y: ep.pos.y, z: ep.pos.z, text: `HIT! +${bossHitScore}`, life: 90, maxLife: 90, color: p.color(255, 0, 0) });
                    enemyProjectiles.splice(i, 1);
                    collectionEffects.push(new CollectionEffect(p, ep.pos.x, ep.pos.y, ep.pos.z, p.color(255, 215, 0)));
                    playSynthesizerSound('impact');
                    continue;
                  }
                }
             }

            let ed = p.dist(ep.pos.x, ep.pos.y, ep.pos.z, player.pos.x, player.pos.y, playerHeight + hoverZ);
            if (ed < 50 && ep.type !== 'reflected_boss_voxel') {
              if (player.invincibilityTimer > 0) {
                 // No damage
              } else if (player.shieldActive) {
                 player.shieldActive = false;
                 collectionEffects.push(new CollectionEffect(p, ep.pos.x, ep.pos.y, ep.pos.z, p.color(0, 255, 0))); // Protective green flash
                 playSynthesizerSound('impact');
                 // Prevent vibe reduction and shake
              } else {
                player.vibe -= 5;
                screenShake = 15;
                player.hitFlash = 10;
                player.combo = 0;
                player.comboTimer = 0;
                playSynthesizerSound('impact');
                for (let j = 0; j < 15; j++) {
                  collectionEffects.push(new CollectionEffect(p, player.pos.x, player.pos.y, player.pos.z, p.color(255, 50, 50)));
                }
              }
              enemyProjectiles.splice(i, 1);
              continue;
            }
            if (ep.life <= 0) enemyProjectiles.splice(i, 1);
          }
          
          p.push();
          const vib = sugarRushTimer > 0 ? p.sin(p.frameCount * 0.8) * 5 : 0;
          p.translate(player.pos.x + vib, player.pos.y, playerHeight + hoverZ);
          p.rotateY(p.frameCount * (sugarRushTimer > 0 ? 0.3 : 0.05));
          
          if (player.hitFlash > 0) {
            p.fill(255, 0, 0, 150);
            p.box(60, 70, 60);
          }
          
          p.specularMaterial(255); 
          p.shininess(100);
          if (playerModel) { 
            if (player.hitFlash > 0) p.emissiveMaterial(255, 50, 50);
            else if (backToBackTimer > 0) p.emissiveMaterial(255, 215, 0);
            p.model(playerModel); 
          } else {
            if (backToBackTimer > 0) p.fill(255, 215, 0);
            else drawPlayer();
          }

          // Power-up Visuals
          if (player.shieldActive) {
            p.push();
            p.noFill();
            p.stroke(0, 255, 120, 180 + p.sin(p.frameCount * 0.2) * 40);
            p.strokeWeight(2);
            p.rotateY(p.frameCount * 0.05);
            p.sphere(80);
            p.pop();
          }
          if (player.invincibilityTimer > 0) {
            p.push();
            p.noFill();
            p.stroke(255, 215, 0, 200);
            p.strokeWeight(3);
            p.rotateX(p.frameCount * 0.1);
            p.rotateZ(p.frameCount * 0.07);
            p.torus(90, 5);
            p.pop();
          }
          
          p.pop();

            if (player.pulseActive) {
              player.pulseRadius += 40;
              p.push(); p.translate(player.pulseOrigin.x, player.pulseOrigin.y, 20); p.noFill(); 
              p.stroke(255, 255, 255, 255 - player.pulseRadius / 4.5); p.strokeWeight(15); p.rotateX(p.PI/2);
              p.ellipse(0, 0, player.pulseRadius); p.pop();
              if (player.pulseRadius > 1400) player.pulseActive = false;
            }

            // Pulse Booster Logic
            if (player.pulseBoosterTimer > 0) {
              player.pulseBoosterTimer--;
              if (p.frameCount % 45 === 0) {
                player.pulseActive = true;
                player.pulseRadius = 0;
                player.pulseOrigin.set(player.pos.x, player.pos.y, player.pos.z);
              }
            }

          if (bossActive) {
            // "The Big Opp" Boss Update & Rendering
            p.push();
            p.translate(bossPos.x, bossPos.y, bossPos.z);
            bossPos.y += p.sin(p.frameCount * 0.02) * 2; // Hover effect
            
            p.rotateZ(p.PI); // Orient drum down towards 6
            p.rotateY(p.frameCount * 0.05); // Spin
            p.scale(3); // 3x scale

            if (bossHitFlash > 0) {
              bossHitFlash--;
              p.emissiveMaterial(255, 50, 50); // Red flash
            } else {
              p.emissiveMaterial(150, 0, 0); // Red glow
            }

            if (drumModel) {
              p.model(drumModel);
            } else {
              p.fill(200, 50, 50);
              p.box(40);
            }
            p.pop();

            let bossBehaviors = ['projectile'];
            if (currentStageConfig && currentStageConfig.bossBehaviors && currentStageConfig.bossBehaviors.length > 0) {
               bossBehaviors = currentStageConfig.bossBehaviors;
            }

            // Behaviors
            if (bossBehaviors.includes('projectile') || bossBehaviors.includes('voxel_shower')) {
              if (p.frameCount % 180 === 0) { // Every 3 seconds
                for (let a = 0; a < p.TWO_PI; a += p.TWO_PI / 8) {
                  // Emit red voxel projectiles outward
                  // Pointing directly towards player's general Z and radiating XY
                  const vx = p.cos(a) * 15;
                  const vy = p.sin(a) * 15;
                  const vz = 10;
                  
                  enemyProjectiles.push({
                     pos: p.createVector(bossPos.x, bossPos.y, bossPos.z),
                     vel: p.createVector(vx, vy, vz),
                     type: 'boss_voxel',
                     life: 250,
                     curve: bossBehaviors.includes('voxel_shower') ? p.random(-0.5, 0.5) : 0,
                     startTime: p.frameCount
                  });
                }
              }
            }

            if (bossBehaviors.includes('area_denial') && p.frameCount % 240 === 0) {
               heatZones.push({
                  x: player.pos.x + p.random(-200, 200),
                  y: player.pos.y + p.random(-200, 200),
                  size: 300,
                  life: 300
               });
            }

            if (bossBehaviors.includes('proximity_burst')) {
               let distToPlayer = p.dist(player.pos.x, player.pos.y, bossPos.z, bossPos.x, bossPos.y, bossPos.z);
               if (distToPlayer < 700 && p.frameCount % 60 === 0) {
                   for (let a = 0; a < p.TWO_PI; a += p.TWO_PI / 16) {
                      enemyProjectiles.push({
                         pos: p.createVector(bossPos.x, bossPos.y, bossPos.z),
                         vel: p.createVector(p.cos(a) * 25, p.sin(a) * 25, 15),
                         type: 'boss_voxel',
                         life: 150,
                         curve: 0,
                         startTime: p.frameCount
                      });
                   }
               }
            }

            let bossShielded = false;
            if (bossBehaviors.includes('defensive_shield') && p.frameCount % 300 < 100) {
                   bossShielded = true;
                   p.push();
                   // Wait, boss is already popped, actually we are outside the push/pop block for visual boss
            }

            if (bossBehaviors.includes('healing') && p.frameCount % 120 === 0 && bossHealth < maxBossHealth) {
                   bossHealth = p.min(bossHealth + 50, maxBossHealth);
                   floatingTexts.push({ x: bossPos.x, y: bossPos.y, z: bossPos.z, text: `+50 HEAL`, life: 60, maxLife: 60, color: p.color(0, 255, 0) });
            }
            
            // Render Boss Visual Shield if active
            if (bossShielded) {
               p.push();
               p.translate(bossPos.x, bossPos.y, bossPos.z);
               p.fill(0, 200, 255, 100);
               p.noStroke();
               p.sphere(150);
               p.pop();
            }
            
            // Check Boss Defeat
            if (bossHealth <= 0) {
              playSixSound();
              // Spawn massive explosion
              for(let i = 0; i < 50; i++) {
                collectionEffects.push(new CollectionEffect(p, bossPos.x + p.random(-100, 100), bossPos.y + p.random(-100, 100), bossPos.z + p.random(-100, 100), p.color(255, 0, 0)));
              }
              if (stage === 5) {
                stage = 6;
                if (difficulty === 'Easy') maxBossHealth = 3000;
                else if (difficulty === 'Hard') maxBossHealth = 12000;
                else maxBossHealth = 6000;
                bossHealth = maxBossHealth;
                // Keep bossActive = true
              } else {
                bossActive = false;
                // Win State transition
                currentState = GameState.TRANSITION;
                transitionTimer = 180;
                stage = 7;
                console.log('VICTORY: Transitioning to Win');
              }
            }
          }

          let spawnRate = 45 - stage * 6;
          if (difficulty === 'Easy') spawnRate = 60 - stage * 5;
          else if (difficulty === 'Hard') spawnRate = 30 - stage * 8;
          let enemyTypes = ['hood', 'cap', 'umbrella', 'suit', 'runway'];
          if (stage >= 2) enemyTypes.push('bottle', 'rusher');
          if (stage >= 3) enemyTypes.push('glove', 'turret');
          let speedMod = 1.0;
          if (difficulty === 'Easy') speedMod = 0.7;
          if (difficulty === 'Hard') speedMod = 1.3;
          let formations = 1;

          if (currentStageConfig) {
             spawnRate = currentStageConfig.spawnRate;
             if (currentStageConfig.enemyTypes && currentStageConfig.enemyTypes.length > 0) {
                 enemyTypes = currentStageConfig.enemyTypes;
             }
             if (currentStageConfig.formations) formations = currentStageConfig.formations;
          }
          
          if (p.frameCount % p.max(5, spawnRate) === 0 && (!bossActive || stage !== 5)) {
            for (let f = 0; f < formations; f++) {
                const type = p.random(enemyTypes);
                let speedVariation = 1;
                if (currentStageConfig && currentStageConfig.speeds && currentStageConfig.speeds.length > 0) {
                   speedVariation = p.random(currentStageConfig.speeds);
                }
                projectiles.push({
                  pos: p.createVector(p.random(-1200, 1200), p.random(-800, 800), usbZOffset + (f * 200)),
                  vel: p.createVector(p.random(-3, 3), p.random(-2, 2), (type === 'rusher' ? 30 + stage * 3 : 20 + stage * 2.5) * speedMod * speedVariation),
                  type,
                  size: 25,
                  hp: type === 'turret' ? 3 : (difficulty === 'Hard' ? 2 : 1), // Add HP for Opps
                  maxHp: type === 'turret' ? 3 : (difficulty === 'Hard' ? 2 : 1),
                  hitFlash: 0,
                  life: 1000
                });
            }
            playSynthesizerSound('spawn');
          }

          // Spawn Power-ups falling "Above the 6IX" (Vertical dropping)
          if (p.frameCount % 120 === 0) {
            let powerupTypes = ['sugar'];
            if (p.random() < 0.15) powerupTypes.push('owl');
            if (p.random() < 0.25) powerupTypes.push('record');
            if (p.random() < 0.35) powerupTypes.push('leaf');
            if (p.random() < 0.1) powerupTypes.push('pulse'); // Rare Pulse Booster
            
            const type = p.random(powerupTypes);
            // Spawn at random top-arc above the structure
            projectiles.push({
              pos: p.createVector(p.random(-500, 500), -1200, 145), // Dropping vertically from screen-top
              vel: p.createVector(0, 10 + stage * 0.5, 0),
              type,
              size: 35,
              life: 1000,
              // @ts-ignore
              falling: true
            });
          }

          for (let i = projectiles.length - 1; i >= 0; i--) {
            let prj = projectiles[i];
            
            if (prj.type === 'turret') {
              // Turret stops at z = -100
              if (prj.pos.z > -100) {
                prj.pos.z = -100;
                prj.vel.z = 0;
                prj.vel.x = 0;
                prj.vel.y = 0;
                if (p.frameCount % 60 === 0) {
                  let vx = player.pos.x - prj.pos.x;
                  let vy = player.pos.y - prj.pos.y;
                  let vz = playerHeight + hoverZ - prj.pos.z;
                  let flyVel = p.createVector(vx, vy, vz).normalize().mult(15);
                  enemyProjectiles.push({
                    pos: p.createVector(prj.pos.x, prj.pos.y, prj.pos.z),
                    vel: flyVel,
                    type: 'runway', // Reusing an asset as projectile
                    life: 150, curve: 0, startTime: p.frameCount
                  });
                }
              }
            } else if (prj.type === 'rusher') {
               // Fast tracking
               const diffX = player.pos.x - prj.pos.x;
               const diffY = player.pos.y - prj.pos.y;
               prj.vel.x += diffX * 0.015;
               prj.vel.y += diffY * 0.015;
               prj.vel.limit(25);
            } else if (prj.type === 'hood' && prj.pos.z > -800) {
              const diffX = player.pos.x - prj.pos.x;
              const diffY = player.pos.y - prj.pos.y;
              prj.vel.x += diffX * 0.005;
              prj.vel.y += diffY * 0.005;
            }

            prj.pos.add(prj.vel);

            // If an enemy (non-sugar) hits the central 6IX platform (radius 240)
            if (prj.type !== 'sugar' && prj.pos.z > -50 && prj.pos.z < 50) {
              const dTo6 = p.createVector(prj.pos.x, prj.pos.y).mag();
              if (dTo6 < 240) {
                 player.vibe -= 0.5 * (stage + 1); // Hit the platform
                 player.combo = 0;
                 player.comboTimer = 0;
                 playSynthesizerSound('impact');
              }
            }

            p.push();
            p.translate(prj.pos.x, prj.pos.y, prj.pos.z);
            p.rotateY(p.frameCount * 0.1);
            
            if (prj.hitFlash && prj.hitFlash > 0) {
              prj.hitFlash--;
              p.emissiveMaterial(255, 0, 0); // Flash red
            }
            
            let m;
            let mType = prj.type;
            if (mType === 'hood') m = hoodModel;
            else if (mType === 'drum') m = drumModel;
            else if (mType === 'cap') m = capModel;
            else if (mType === 'umbrella') m = umbrellaModel;
            else if (mType === 'suit') m = suitModel;
            else if (mType === 'runway') m = runwayModel;
            else if (mType === 'bottle') m = bottleModel;
            else if (mType === 'glove') m = gloveModel;
            else if (mType === 'owl') m = owlPowerupModel;
            else if (mType === 'record') m = recordModel;
            else if (mType === 'leaf') m = leafModel;
            else if (mType === 'pulse') m = pulsePowerupModel;
            
            p.specularMaterial(255); 
            p.shininess(30);

            if (m) { 
              p.model(m); 
            } else {
              if (mType === 'hood') drawHood();
              else if (mType === 'drum') drawDrum();
              else if (mType === 'cap') drawCap();
              else if (mType === 'umbrella') drawUmbrella();
              else if (mType === 'suit') drawSuit();
              else if (mType === 'runway') drawRunway();
              else if (mType === 'bottle') drawBottle();
              else if (mType === 'glove') drawGlove();
              else { p.fill(100, 255, 200, 200); p.sphere(30); } // Sugar
            }
            p.pop();

            if (prj.type === 'drum' && p.frameCount % 20 === 0 && prj.pos.z > -100) {
              heatZones.push({ x: prj.pos.x, y: prj.pos.y, size: 150, life: 300 });
            }
            // AoE Pre-Warning for Drums
            if (prj.type === 'drum' && prj.pos.z > -500) {
              p.push();
              p.translate(prj.pos.x, prj.pos.y, 0);
              p.noFill();
              p.stroke(255, 0, 0, p.map(prj.pos.z, -500, 0, 0, 200));
              p.strokeWeight(3);
              const warningSize = 150 * p.map(p.frameCount % 10, 0, 10, 0.8, 1);
              p.ellipse(0, 0, warningSize);
              p.pop();
            }
            const d = p.dist(player.pos.x, player.pos.y, playerHeight + hoverZ, prj.pos.x, prj.pos.y, prj.pos.z);
            if (d < 70) {
              let col = p.color(255);
              
              if (['sugar', 'owl', 'record', 'leaf', 'pulse'].includes(prj.type)) {
                player.combo++;
                player.comboTimer = 180;
                let scoreGain = 20 * stage;
                if (player.multiplierTimer > 0) scoreGain *= 2;
                scoreGain *= Math.max(1, Math.floor(player.combo / 4));
                player.score += scoreGain;
                player.scoreBumpTimer = 15;
                floatingTexts.push({ x: prj.pos.x, y: prj.pos.y, z: prj.pos.z, text: `+${scoreGain}`, life: 60, maxLife: 60, color: p.color(0, 255, 255) });
              }

              if (prj.type === 'sugar') {
                sugarRushTimer = 220;
                col = p.color(255, 150, 0);
              } else if (prj.type === 'owl') {
                player.invincibilityTimer = 240; // 4 seconds
                col = p.color(255, 215, 0);
              } else if (prj.type === 'record') {
                player.multiplierTimer = 300; // 5 seconds
                col = p.color(180, 180, 255);
              } else if (prj.type === 'leaf') {
                player.shieldActive = true;
                col = p.color(255, 50, 50);
              } else if (prj.type === 'pulse') {
                player.pulseBoosterTimer = 180; // 3 seconds of pulsing
                col = p.color(255, 0, 255);
              } else {
                if (player.invincibilityTimer > 0) {
                  // Immune
                } else if (player.shieldActive) {
                  player.shieldActive = false;
                  collectionEffects.push(new CollectionEffect(p, prj.pos.x, prj.pos.y, prj.pos.z, p.color(0, 255, 0))); // Protective green flash
                  playSynthesizerSound('impact');
                  // No screen shake or hit flash
                } else {
                  player.vibe -= 15;
                  screenShake = 25;
                  player.hitFlash = 15;
                  player.combo = 0; // Break combo
                  player.comboTimer = 0;
                  playSynthesizerSound('impact');
                  for (let j = 0; j < 25; j++) {
                    collectionEffects.push(new CollectionEffect(p, player.pos.x, player.pos.y, player.pos.z, p.color(255, 50, 50)));
                  }
                }
              }
              // Add collection effect for powerups
              if (['sugar', 'owl', 'record', 'leaf', 'pulse'].includes(prj.type)) {
                collectionEffects.push(new CollectionEffect(p, prj.pos.x, prj.pos.y, prj.pos.z, col));
              }
              projectiles.splice(i, 1);
              continue;
            }

            // Nature-Aligned Sub-Projectiles (Fires faster and more accurately as stage progresses)
            if (prj.type === 'drum' && p.frameCount % p.max(25, 90 - stage * 13) === 0) {
              // Speed variation: +/- 20%
              let baseSpeed = 18 + stage * 2.5;
              let speed = baseSpeed * p.random(0.8, 1.2);
              
              let shootVel = p.createVector(player.pos.x - prj.pos.x, player.pos.y - prj.pos.y, (playerHeight + hoverZ) - prj.pos.z).normalize().mult(speed);
              
              // Add a slight "wiggle" to trajectory in later stages
              let curveAmp = stage >= 2 ? p.random(-0.2, 0.2) : 0;
              shootVel.rotate(curveAmp);
              
              enemyProjectiles.push({
                pos: prj.pos.copy(),
                vel: shootVel,
                type: prj.type,
                life: 140,
                // Custom properties for trajectory logic (curving)
                curve: curveAmp * (1 + stage * 0.5), // Curve increases with stage
                startTime: p.frameCount
              });
            }
            if (player.pulseActive) {
               const pd = p.dist(player.pulseOrigin.x, player.pulseOrigin.y, prj.pos.x, prj.pos.y);
               const pulseOuter = player.pulseRadius / 2;
               const pulseInner = pulseOuter - 60;
               if (pd < pulseOuter && pd > pulseInner) {
                 const isPowerup = ['sugar', 'owl', 'record', 'leaf', 'pulse'].includes(prj.type);
                 if (prj.vel.z > 0 && !isPowerup) { // Only score if we reverse it and not a powerup
                   if (prj.hp !== undefined) {
                     prj.hp--;
                     prj.hitFlash = 10;
                   }
                   if (prj.hp === undefined || prj.hp <= 0) {
                     player.combo++;
                     player.comboTimer = 180;
                     let scoreGain = 50 * stage;
                     if (player.multiplierTimer > 0) scoreGain *= 2;
                     scoreGain *= Math.max(1, Math.floor(player.combo / 2));
                     player.score += scoreGain;
                     player.scoreBumpTimer = 15;
                     floatingTexts.push({ x: prj.pos.x, y: prj.pos.y, z: prj.pos.z, text: `+${scoreGain} IMPACT`, life: 60, maxLife: 60, color: p.color(255, 215, 0) });
                     prj.vel.z = -150;
                     playSynthesizerSound('impact');
                   } else {
                     prj.vel.z = -30;
                     floatingTexts.push({ x: prj.pos.x, y: prj.pos.y, z: prj.pos.z, text: `HIT!`, life: 30, maxLife: 30, color: p.color(255, 100, 100) });
                     playSynthesizerSound('impact');
                   }
                 } else if (isPowerup) {
                   prj.vel.z = -150;
                 }
               }
            }
            if (prj.pos.z > 1200 || (prj.falling && prj.pos.y > 1200)) projectiles.splice(i, 1);
          }

          heatZones.forEach((z, i) => {
            p.push(); p.translate(z.x, z.y, 10); p.noStroke();
            p.fill(255, 50, 0, 100 + p.sin(p.frameCount * 0.2) * 60); p.ellipse(0, 0, z.size); p.pop();
            z.life--; if (z.life < 0) heatZones.splice(i, 1);
          });
        }

        // HUD Rendering Layer
        if (currentState === GameState.PLAY || currentState === GameState.PAUSE || currentState === GameState.TRANSITION) {
          drawGameplayHUD();
        }

        if (currentState === GameState.WIN) {
          uiGraphics.clear();
          uiGraphics.background(0, 150);
          uiGraphics.fill(218, 165, 32); // Gold
          uiGraphics.textAlign(p.CENTER, p.CENTER);
          uiGraphics.textSize(56);
          uiGraphics.textStyle(p.BOLD);
          uiGraphics.text("THE 6IX IS DEFENDED", p.width / 2, p.height / 2 - 120);

          uiGraphics.fill(255);
          uiGraphics.textSize(24);
          uiGraphics.text("UNLOCKED: SHADOWS OF THE 6IX", p.width / 2, p.height / 2 - 60);

          uiGraphics.fill(200);
          uiGraphics.textSize(16);
          uiGraphics.text(`FINAL IMPACT: ${p.floor(player.score)}`, p.width / 2, p.height / 2 + 120);

          uiGraphics.fill(50, 50, 50, 200);
          uiGraphics.rect(p.width / 2 - 130 - 140, p.height - 80, 260, 40, 5);
          uiGraphics.rect(p.width / 2 - 130 + 140, p.height - 80, 260, 40, 5);
          uiGraphics.fill(255);
          uiGraphics.textSize(18);
          uiGraphics.text("MAIN MENU", p.width / 2 - 140, p.height - 60);
          uiGraphics.text("CREDITS", p.width / 2 + 140, p.height - 60);

          uiGraphics.fill(150);
          uiGraphics.textSize(14);
          uiGraphics.text(rewardTrack && rewardTrack.muted ? "AUDIO MUTED [M]" : "MUTE AUDIO [M]", p.width - 100, p.height - 40);

          p.push();
          p.camera(0, 0, 800, 0, 0, 0, 0, 1, 0);
          p.ambientLight(255);
          p.directionalLight(255, 215, 0, 0.5, 1, -0.5); // Gold light

          // Center Spinning Gourd
          p.push();
          p.translate(0, 0, 0);
          const beatScale = 1.5 + (bassEnergy / 255.0) * 0.3; // audio reactive
          p.scale(beatScale);
          p.rotateY(p.frameCount * 0.02);
          if (playerModel) {
            // Tie intensity of glow to mid-range frequencies
            const glow = p.map(midEnergy, 0, 255, 50, 255);
            p.emissiveMaterial(glow, glow * 0.8, 0); // Reactive gold glow
            p.model(playerModel);
          }
          p.pop();

          p.resetMatrix();
          p.ortho(-p.width/2, p.width/2, -p.height/2, p.height/2, -1000, 1000);
          // @ts-ignore
          const gl = p._renderer?.drawingContext;
          if (gl) gl.disable(gl.DEPTH_TEST);
          p.imageMode(p.CENTER);
          p.image(uiGraphics, 0, 0);
          if (gl) gl.enable(gl.DEPTH_TEST);
          p.pop();
        }
      };


      p.keyPressed = () => {
        if (!hasInteracted) {
          hasInteracted = true;
          if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume();
          }
        }

        if (currentState === GameState.CINEMATIC && cinematicTimer > 60) {
          currentState = GameState.START;
          return;
        }

        if (p.keyCode === 32) {
          player.pulseActive = true;
          player.pulseRadius = 0;
          player.pulseOrigin.set(player.pos.x, player.pos.y, player.pos.z);
        }
        if (p.key === 'p' || p.key === 'P') {
          if (currentState === GameState.PLAY) currentState = GameState.PAUSE;
          else if (currentState === GameState.PAUSE) currentState = GameState.PLAY;
        }
        if (p.key === 'm' || p.key === 'M') {
          if (rewardTrack) {
            rewardTrack.muted = !rewardTrack.muted;
          }
          if (lobbyTrack) {
            lobbyTrack.muted = !lobbyTrack.muted;
          }
          if (setupTrack) {
            setupTrack.muted = !setupTrack.muted;
          }
          if (loomingTrack) {
            loomingTrack.muted = !loomingTrack.muted;
          }
          if (finalDefenseTrack) {
            finalDefenseTrack.muted = !finalDefenseTrack.muted;
          }
          if (sixSoundTrack) {
            sixSoundTrack.muted = !sixSoundTrack.muted;
          }
        }
      };

      p.mousePressed = () => {
        if (!hasInteracted) {
          hasInteracted = true;
          // Resume audio context and play lobby music on first interaction
          if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume();
          }
        }

        if (currentState === GameState.CINEMATIC && cinematicTimer > 60) {
          currentState = GameState.START;
          return;
        }

        if (currentState === GameState.WIN) {
          // Check for Main Menu button click
          const bx = p.width / 2;
          const by = p.height - 60;
          if (p.mouseX > bx - 130 - 140 && p.mouseX < bx + 130 - 140 && p.mouseY > by - 20 && p.mouseY < by + 20) {
            currentState = GameState.START;
            if (rewardTrack) {
              rewardTrack.currentTime = 0;
            }
          } else if (p.mouseX > bx - 130 + 140 && p.mouseX < bx + 130 + 140 && p.mouseY > by - 20 && p.mouseY < by + 20) {
             console.log("CREDITS: Game built by AI Studio Build.");
          }
          return;
        }

        if (currentState === GameState.START) {
          const bx = p.width / 2;
          const by = p.height - 42;
          const overStartButton = p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > by - 35 && p.mouseY < by + 35;
          
          if (overStartButton) {
            playSixSound();
            currentState = GameState.DIFFICULTY;
          }
        } else if (currentState === GameState.GAMEOVER) {
          const bx = p.width / 2;
          const byRetry = p.height / 2 + 90;
          const byMenu = p.height / 2 + 160;

          if (p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > byRetry - 25 && p.mouseY < byRetry + 25) {
            playSixSound();
            // Start game directly (using last selected difficulty)
            currentState = GameState.START_TRANSITION;
            transitionTimer = 30;
            framesWithoutDamage = 0;
            backToBackTimer = 0;
            player.score = 0;
            player.displayScore = 0;
            player.invincibilityTimer = 0;
            player.multiplierTimer = 0;
            player.shieldActive = false;
            sugarRushTimer = 0;
            sugarParticles = [];
            player.pos.set(0, 0, 0);
            player.vel.set(0, 0, 0);
            projectiles = [];
            enemyProjectiles = [];
            heatZones = [];
            stage = 1;
            fetchStageConfig();
            usbZOffset = -5000;
            usbTargetZ = -5000;
            bossActive = false;
            bossHealth = 0;
            player.vibe = 100;
          } else if (p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > byMenu - 25 && p.mouseY < byMenu + 25) {
            playSixSound();
            currentState = GameState.START;
          }
        } else if (currentState === GameState.DIFFICULTY) {
          const diffY = p.height / 2;
          const diffOptions: ('Easy' | 'Normal' | 'Hard')[] = ['Easy', 'Normal', 'Hard'];
          let startDx = p.width / 2 - 140;
          diffOptions.forEach((opt, idx) => {
            let dx = startDx + idx * 140;
            if (p.mouseX > dx - 60 && p.mouseX < dx + 60 && p.mouseY > diffY - 40 && p.mouseY < diffY + 40) {
              difficulty = opt;
              playSixSound();
            }
          });

          // Check for "DEFEND THE 6IX" button bounds
          const bx = p.width / 2;
          const by = p.height / 2 + 150;
          const overStartButton = p.mouseX > bx - 130 && p.mouseX < bx + 130 && p.mouseY > by - 35 && p.mouseY < by + 35;
          
          if (overStartButton) {
            playSixSound(); 
            currentState = GameState.START_TRANSITION;
            transitionTimer = 30;
            framesWithoutDamage = 0;
            backToBackTimer = 0;
            player.score = 0;
            player.displayScore = 0;
            player.invincibilityTimer = 0;
            player.multiplierTimer = 0;
            player.shieldActive = false;
            sugarRushTimer = 0;
            sugarParticles = [];
            player.pos.set(0, 0, 0);
            player.vel.set(0, 0, 0);
            projectiles = [];
            enemyProjectiles = [];
            heatZones = [];
            stage = 1;
            fetchStageConfig();
            usbZOffset = -5000;
            usbTargetZ = -5000;
          }
        }
      };
    };

    