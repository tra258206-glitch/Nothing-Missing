# Nothing Missing

**There is a hole in your sight, and your brain is hiding it. Find it in a minute, compete with a neural network that does the same job, and see why people with glaucoma don't notice what they lose.**

[**Try it**](https://tra258206-glitch.github.io/Nothing-Missing/) (phone or computer, English and Vietnamese, nothing to install). Cover your left eye, look at the cross, and slowly come closer or go back. At one distance the sun goes out.

![The front page looks like a sunset. The sun is the optic disc of an eye and the branches around it are blood vessels. The headline shrinks line by line like an eye chart: There is a hole in your sight. Your brain is hiding it.](screenshot.jpg)

## The question

Where the optic nerve leaves the eye there are no light cells. Everybody has this hole, about as wide as three fingers held at arm's length, and nobody sees it, because the brain fills it in. **How good is that guess, can a small neural network make the same one, and what happens when the hole grows?**

The last part is not a game. Glaucoma makes such holes. [Half of the people who have it don't know](https://www.cdc.gov/vision-health/about-eye-disorders/glaucoma.html). Posters often show it as a black tunnel, but when 50 patients were asked to choose the picture closest to what they see, [not one chose black](https://pubmed.ncbi.nlm.nih.gov/23415421/). They chose blur, missing parts, or "I notice nothing".

## Three things to do

1. **Find it.** A dot moves away from the cross. Tap when it vanishes and when it comes back. Then eight dots come out of the hole, and the page draws the oval that fits their edge best. You learn how big it is and how far away you sit.
2. **You against the machine.** Five pictures appear with something hidden exactly in your blind spot: a cat, a broken bar, a patch on stripes, a ring, a child at a wall. Say what you saw. The network gets the same picture with the same hole cut out and paints its own guess, live. Do you two agree?
3. **Through other eyes.** A street and a staircase, or your own photo, with the losses of glaucoma in four stages. Switch between what is there, how posters draw it (black) and how it may feel (painted over by the network). The page lists what is missing right now: the child, the ball, the cat. Tap the picture to look somewhere else.

## Where neuroscience and AI meet

**The network has the job of the visual cortex.** It gets the surroundings of a hole and has to say what is inside. First it looks from far away, at 64 × 64 pixels, and makes a rough guess; then it looks closer, twice, and corrects its own guess. Being wrong on training pictures is the only teacher it has.

**What it has seen decides what it sees.** We raised the same network twice. One grew up with pictures full of lines. Its twin saw only clouds. Then both got bars and stripes with a hole in the middle, in 12 directions:

| | error inside the hole (0 to 255) |
| --- | --- |
| raised among lines (32,000 steps) | **14** |
| the same network after its first 6,000 steps | 20 |
| raised among clouds (8,000 steps) | 52 |
| no learning, colours flow in from the edge | 51 |

The network raised among lines carries on 24 of 24 bars and stripes. Its twin is no better than letting the colours flow in: in its world nothing ever went straight on. It is a small echo of a famous experiment: kittens that grew up among stripes of one direction later [hardly reacted to lines of the other](https://doi.org/10.1038/228477a0) (Blakemore and Cooper, 1970).

**We don't claim that a brain works like this.** Predictive coding says that the brain guesses missing input from what it has learned, and [models of the blind spot](https://doi.org/10.1371/journal.pone.0151194) (Raman and Sarkar, 2016) do fill in bars that way. Others argue that nothing is painted at all and the gap is [simply closed](https://doi.org/10.1097/OPX.0000000000002048) (Peli and colleagues, 2023). The game shows where you and the network differ, and those are the interesting cases.

## Methodology

```mermaid
flowchart LR
  A["You: dot goes out,<br>dot comes back"] --> B["eye.js<br>distance, degrees,<br>shape of the hole"]
  B --> C["scenes.js<br>picture with something<br>hidden in the hole"]
  C --> D[You say what you saw]
  C --> E["brain.js + brain.c<br>hole cut out,<br>network guesses"]
  D --> F[Agree or not?]
  E --> F
  G["eye.js<br>arcs of nerve fibres"] --> H["street, stairs,<br>your photo"] --> E
```

**Measuring.** The dot goes out about 13.5° from the point you look at, so its place on the screen gives away how far your eye is ([Li et al., 2020](https://doi.org/10.1038/s41598-019-57204-1)). A finger is always a little late. The dot therefore travels out and back again, and the two delays cancel each other out.

**Pictures to learn from.** No photo was used. `pictures.py` draws 16,000 pictures: overlapping shapes, stripes, walls with windows, floors that run away from you, shadows, noise. Small rings like the one in the game, the street and the stairs are not among them.

**The network.** 827,139 numbers, three sizes of picture, dilated convolutions, trained for 32,000 steps on two processor cores in about two hours. The first guess for the hole is made without learning: colours flow in from the edge. The network only learns what has to change. Weights are stored as single bytes (816 KB). In the browser the sums run in less than 400 lines of C, compiled to WebAssembly, in the background. Nothing leaves the device.

**Fine detail.** The game shows the pure guess of the network. For the street, the stairs and your photo, one more step borrows fine detail from similar places in the same picture ([PatchMatch](https://doi.org/10.1145/1531326.1531330), written again from scratch), and prefers places that agree with the network's guess.

**Losses.** Nerve fibres cross the retina in arcs, and where a bundle dies an arc of the picture is lost. The shapes follow the [formulas of Jansonius et al. (2009)](https://doi.org/10.1016/j.visres.2009.04.029), measured on 55 eyes. The pictures are drawn in real angles, 60° wide, so the hole hides what it would hide in a street of that size.

## Does it work?

`node --test` runs 11 checks. The important ones: the network gives exactly the same answer whatever is hidden in the hole, so it never peeks; no pixel outside the hole changes; bars and stripes in 12 directions are carried on.

On 100 real photos ([BSDS500](https://github.com/BIDS/BSDS500), test part) that the network had never seen, with one hole of the size of a blind spot in each:

| filled by | error (0 to 255) | similarity (SSIM) |
| --- | --- | --- |
| our network | **24.51** | **0.458** |
| colours that flow in | 28.87 | 0.413 |
| Telea's method (OpenCV) | 27.70 | 0.409 |

The network was closer than the flowing colours on 81 of 100 photos and closer than Telea's method on 81. Its guesses are blurred: when many things could be in the hole, a safe guess is a soft one.

## What real people saw

Eight people tried it, five on a phone and three on a laptop. No names were written down. For seven of them the page could measure the blind spot. The eighth saw the dot from the start in almost every direction; the page now says so instead of showing an average.

| seven people | smallest | largest |
| --- | --- | --- |
| width | 4.8° | 6.5° |
| height | 6.0° | 8.6° |

Are these differences between eyes, or only between fingers? One person measured the same eye three times. The three results were at most 0.4° apart, while people were up to 1.7° apart in width and 2.6° in height. So chance taps are probably not the main reason. But a finger that is 0.3 seconds slower makes the spot look about 0.6° bigger, and the page lets every blind spot start at the same angle, 13.5°. Part of the differences can still come from the method, and only one person repeated the test.

Five of the seven used an earlier version of the page. Their taps were read from the screenshots and put into the sums that the page uses now.

Three people also played against the machine, two of them in the earlier version. In 10 of their 15 answers they saw the same as the network. Twice somebody saw a dark hole, and three times somebody saw the hidden thing.

## Limits

This is an experiment, not an eye test: it cannot find a disease, and it cannot tell you that your eyes are fine. The measuring was tested with a simulated eye and eight people, and that is not a study. The stages are typical shapes, not a forecast. Large losses are painted as blur because the network has nothing to go by, and how that really feels nobody can show on a screen.

## Run it, test it, train it

```bash
python3 -m http.server          # then open http://localhost:8000
node --test                     # Node 22 or newer
pip install torch numpy opencv-python-headless
python3 pictures.py lines.npy 10000 1 && python3 pictures.py simple.npy 6000 1 --simple
python3 train.py lines.npy simple.npy --steps 32000 && python3 train.py --export net.pt brain.bin
python3 pictures.py clouds.npy 10000 1 --clouds && python3 train.py clouds.npy --steps 8000 --out twin.pt && python3 train.py --export twin.pt clouds.bin
# after a change in brain.c: compile it and put the result into brain.js (base64 -w0 brain.wasm)
clang --target=wasm32 -O3 -msimd128 -mbulk-memory -ffast-math -nostdlib -Wl,--no-entry -Wl,-z,stack-size=65536 -o brain.wasm brain.c
```

| File | What it does |
| --- | --- |
| `index.html`, `styles.css`, `fonts.css` | the page |
| `app.js` | front page, tests, game, "through other eyes" |
| `eye.js` | sums about eyes: angles, the blind spot, arcs of lost sight |
| `scenes.js` | every picture, drawn with code |
| `brain.js`, `brain.c` | filling a hole, from rough to fine |
| `brain.bin`, `clouds.bin` | the weights of the two networks |
| `words.js` | all texts in English and Vietnamese |
| `pictures.py`, `train.py` | training pictures and training |
| `test.js` | the checks |

## Credits

Everything was made for the NeuroAI Hackathon, December 2026. Claude, an AI assistant by Anthropic, suggested the idea, made the code, the drawings and the texts, and worked out the numbers from the testers' screenshots.

**My own part:** I asked my friends to try the page and wrote down their results, measured my own eye three times, asked why the blind spot is different from person to person, and wrote my answer for the Devpost page.

Fonts: [Optician Sans](https://optician-sans.com) (ANTI Hamar and Fábio Duarte Martins), made from the letters of the eye chart, [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/) (Braille Institute), made for people who see badly, and [Be Vietnam Pro](https://github.com/bettergui/BeVietnamPro), all under the SIL Open Font License. BSDS500 (Arbeláez et al., UC Berkeley) was used only to measure and is not part of this repository. Code: [MIT](LICENSE).

If something about your sight worries you, see an eye doctor.
