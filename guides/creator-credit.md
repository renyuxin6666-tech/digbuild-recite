# When someone uses your asset

Suppose a colleague asks to use one of your Blender scenes. Agree on the intended use and how you want to be credited. If you have agreed a fee, keep those terms with your project agreement. The utilities here address one specific part of that exchange: identifying the version that actually made it into a later result.

## Send a reply the creator can read

Open [Write to a creator](https://renyuxin6666-tech.github.io/digbuild-recite/creators/?view=write). Select the generated motion receipt or the three JSON files from the Blender credit export below. Add your name or alias, what you made, and what the work saved you from rebuilding. If you have recorded usage for two runs of the same task and model, you can include their input-plus-output token counts. The creator sees these as borrower-reported. Someone who only tried the public effect can send a preview note. The desk counts derived results separately.

Your browser signs the reply with its own device key. Send the link or download and send the reply file. The creator can open it on a different device, verify the signature and choose **Save to my desk**. Reimporting the same reply keeps one entry. The desk stays in that browser. Keep signed files for recovery. Anyone with a reply link can read its contents.

A signature detects changes to the signed content. Names are declarations. A creator can compare the key fingerprint with a previously trusted one. The Huayan case links to a fixed revision of its historical development-ledger receipt. New replies carry a device signature. Token comparisons can inform an agreement on rewards. The product does not currently issue payouts.

## Before you hand it over

From the repository root, point the helper to your project and select one file inside it. The title, authors and licence are your declarations. Pass `--author` again for each additional author. Use the licence that actually applies to your asset.

```sh
node tools/creator/handoff.mjs --project "/absolute/path/to/creator-project" --file "models/entrance.blend" --title "Entrance study" --author "Your name" --license "CC-BY-4.0"
```

The command hashes the selected file and writes a new `handoff.json` under the project's `recite-share/` directory. Open it and review the credit and licence. Give it to the borrower alongside the authorised file through your usual delivery channel. The helper publishes nothing.

## In the borrower’s Codex project

Place the supplied file in the borrower’s project and keep the leaf filename from the handoff. The borrower can say:

> Use ReCite to match this handoff to the file I selected. Check the change I requested. If it is eligible, edit a copy, reopen it and give me the accepted unit ID and the source credit.

The released runner supports one object-location operation in a self-contained Blender scene. A mismatch stops registration. A successful registration or prepared working copy carries no accepted use by itself.

## Return credit to the creator

After the runner has accepted the edit, take its unit ID from `recite_get_record` or `recite_list_records`. From the repository root:

```sh
node tools/creator/export-credit.mjs --project "/absolute/path/to/borrower-project" --unit "unit-REPLACE_WITH_ACCEPTED_ID"
```

Export checks that the original handoff, local adoption and parent version agree, and hashes the derived file again. It writes a new folder with the original handoff, the accepted adoption record, the parent–child relationship and a plain-text credit note. The handoff includes the task text supplied with it. Review the four files, then send them to the creator if you choose. The model and the contents of the borrower’s chat are outside the export.

The creator can inspect those three JSON files with `node examples/first-reuse/check.mjs "/path/to/received/folder"`. Use the source and result fingerprints when identifying the files in a project credit. The adoption ID identifies a logical edit. Re-exporting or resending the same record does not establish another use.

## What that record means

It documents the borrower’s local runner result and preserves the source declarations. Anyone receiving the files can check their consistency. Independent identity verification, public aggregation and settlement require additional infrastructure. A prospective fee still depends on the parties’ agreement. [Inspect a completed example](../examples/first-reuse/evidence/credit.txt)
