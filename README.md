# not a single original experience

Make a little person, finish "be the first person to", and do it together with everyone who did it before.

- `public/` the website. `scene.js` holds everything people can wear, do and visit.
- `src/worker.js` the server: reads the text with AI, matches deeds by meaning, keeps each person's look and sentence.
- `preview/` only for the Claude preview. The live site does not use it.

## Put it online, or update it

Install Node.js (LTS) and verify the email of your Cloudflare account. On Windows double-click `launch.bat`; elsewhere run `node launch.mjs`. Run it again after any change.

## Add your domain

Buy it at Cloudflare (Domains > Register), uncomment `routes` in `wrangler.jsonc`, put your domain in, and run `launch.bat` again.

## Take something down

One deed, or one person's sentence:

`npx wrangler d1 execute original-experience --remote --command "UPDATE deeds SET hidden = 1 WHERE core = 'the deed'"`

`npx wrangler d1 execute original-experience --remote --command "UPDATE plays SET hidden = 1 WHERE text = 'the sentence'"`

## Tests

`npm test` runs the server code with the AI faked. Real AI answers can only be checked after deploying.

## What counts as the same deed

The rules are the `RULES` text in `public/scene.js`. The AI uses them to shorten a sentence, to match it and to draw it. In short: the reason never counts, everything else does, and a place counts by what it is to the person.

## Which AI reads the sentences

Without a key it is Cloudflare's free model. To use Claude, add a secret named `ANTHROPIC_API_KEY` to the Worker in the Cloudflare dashboard (Settings > Variables and Secrets). Never put the key in this repository. `CLAUDE_MODEL` can name another Claude model.

Every push to `main` updates the live site through Cloudflare Workers Builds.

Delete things at `/admin`. Set the password as a secret named `ADMIN_KEY` in Cloudflare (12 characters or more). Deleting hides, so it can be undone.
