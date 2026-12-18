# Decisions and departures from the design pack

The pack in `docs/source/design_handoff_trailer_checks/` is the spec. Everything here
is either a decision the business made after the pack was drawn, or a place where the
pack does not say and something had to be built. Each one can be changed.

## Decided by the business (8 October 2026)

| Pack says | Built as | Why |
|---|---|---|
| React Native or Expo phone app | Installable web app (PWA), one codebase, phone and office | "it's just website based like all the others" |
| Email from `checks@stc-uk.com`, sent by the system | The phone's share screen opens with the PDF and zip attached; the user picks the office address and taps Send in their own mail app | No DNS changes are possible. The email comes from the signed-in user's own STC mailbox on their phone |
| "Sent" when the office has the email | "Sent" when the check has reached the database (the office screen reads that). The app cannot see whether the email itself went | A website cannot see inside the phone's mail app |
| Stock sheet read at 06:00 | A macro inside each workbook sends it on every save, from any PC | No server task, no PC left on, no ITG. Arrives within seconds |
| Status Sold shows an amber warning | On a check out: a trailer on a sales order, on the Sold List tab, or on hire in Fleet Serve is expected. Anything else asks "Confirm you're checking out the correct trailer". Check ins never ask | "if it's on a sales order it's expected to be checked out, same as if it's sold" |
| 7 sites | Carrington only for now; more are added in Lists and wording, Sites | |
| Customer and rate typed in | Filled from Fleet Serve when the trailer is on hire (tagged Fleet Serve), else from the stock sheet's Customer column, else typed | Fleet Serve is now connected |
| 10 trailer types | Fridge kept, plus the pack's rigid truck and van drawings as types | "yes add fridge" |
| Axle type sets the tyre layout | The count comes from the Description ("Tri Axle", "Tandem"). Axle Type is the make (BPW Drum). Where the description does not say, the app asks once and remembers for that trailer | BPW and SAF come in every axle count |

## Not drawn, built from the nearest drawn thing

- **Hub steps.** The hub lists the steps that apply. "7 of 11 steps" in the pack becomes the real count for the trailer.
- **Not fitted.** Items use OK / Damaged / Not fitted, from the pack's inputs section and its words table ("Item N/A" becomes "Not fitted"), over the flow screen's "N/A".
- **Camera blocked.** A website cannot open the phone's settings, so the main button is "Try again" and "How do I do this?" shows the steps for iPhone and Android.
- **Too dark.** The pack draws the blurry warning. A dark photo uses the same screen titled "This photo looks too dark".
- **Guide text per shot.** Only the nearside front shot has guide text in the pack. The others are blank until somebody writes them in the Check builder.
- **Tyre make.** The pack shows "Axle 1 · Michelin" but draws no way of entering the make, so it is not asked.
- **Damage zones.** Zone names ("Nearside, rear axles") follow the lines already in the drawings (panel lines at 170, 320, 470, the chassis at 150, the wheels from 454). They are editable lists.
- **Office damage card.** The section 17 desk draws an older zone plan. The record uses the section 27 and 28 drawings with pins, the same as the PDF.
- **Tablet layout.** On a tablet the phone screens show at phone width. The pack's "check list beside the current step" is not built yet.
- **Email the office.** A button on the Sent screen, built with the pack's primary button.
- **Wording written for screens the pack does not word**, all short and in the pack's voice: "Got it" on the "checked out your trailer" banner, "Lock the phone", "Open the office", "Refresh the stock sheet now", "Change to check in", "Change trailer", "Mark them OK", "Under the legal limit. It will be flagged to the office.", "More than 5,000 km from last time", "Not on the stock sheet", "Making the PDF and zip", "Email ready in your mail app", "This phone can't attach files to an email from here", "Type the code, or tap the link in the email on this phone.". Wording a screen shows from the checklist (questions, warnings) is editable in Lists and wording.
- A button label too long for a small phone wraps onto a second line inside the button instead of running off its edges. The pack's labels are all one line at the widths it draws.

- **No STC number yet.** New builds sit on the stock sheet with a chassis number and no STC number. Typing that chassis number finds the trailer and asks first: "No STC number yet", "A trailer usually needs its STC number before it's checked in", "Ask the office to add it to the stock sheet, then search again", with "Pick another trailer" and "Carry on without one". A check that carries on is flagged. Not drawn in the pack; built from its not-your-trailer sheet.
- **Same way twice.** If the last check the app has for a trailer went the same way (out then out, or in then in), it asks first: "{trailer} was checked out on {date} at {time}", "By {name}, ref {ref}. It hasn't been checked in since.", "Carry on only if this is a new check out. The office will see it flagged." Trailers the app has no history for are not asked about. Built from the same sheet.
- **Flags on the office record.** The record shows a "Flagged on the phone" card listing what the phone flagged. The PDF does not, because the pack's PDF has no place for it; the CSV in the zip does.

- **Camera not ready.** If the shutter is pressed before the camera has sent a picture, the camera says "The camera wasn't ready. Wait a second and take it again." A gallery photo that will not open says "That photo couldn't be opened. Pick another or take one." Both show on the camera screen in the pack's red, instead of a phone pop-up.
- **Unfinished checks follow the person.** An unfinished check saves itself to the office a moment after each change, photos included, so the same person can carry it on from any device they sign in on. The newer copy wins if both are changed.

- **The PDF is one page, by instruction from the business**, replacing the pack's page 1 plus following pages. In order: the navy band with the STC logo, "TRUCK CENTRE" in STC red and the STC number; the details grid with the asset as STC number then C number; the readings in the same cells; general checks in two columns with a tick, cross or dash, spaced to run the length of the tyre drawing; the tyres drawn from above to a real trailer's proportions (red at or under the legal limit, amber at or under the low tread warning); the damage drawings in one row (nearside and offside always, front, rear and roof when marked, front and rear cropped to their middle half so every drawing stands the same height) with NEARSIDE and OFFSIDE in Panton; a key to the type letters, once; the damage table with the type as its letter and the note taking whatever width the other columns leave; the signature row. Inter and Panton only: Inter is embedded from public/fonts. Rules are thinner and lighter than the pack's BD. The footer reads "STC 145564 · Check out sheet". A check with a lot of damage carries the table onto a second page.

- **Trailer ends drawn to scale.** The pack's rear and front drawings are nearly twice as wide as a real trailer's end. From the business, they are narrowed about the middle to 0.55 of the width, on the phone and the report, and the damage zones for those views move with them (migration 008).
- **Pins point at the spot.** The pack places a pin's box with its bottom on the spot, which leaves the turned tip about 6px below it. The tip now lands on the spot, on the phone and on the report.
- **Report details, from the business.** Company name "STC Sales & Leasing", STC in white and the rest in STC red; "CHECK OUT" in light grey so the trailer number stands out; values in the top cards a weight lighter (Inter SemiBold); the readings cards sized to their content; signature cards with the value centred under the label; tyres drawn from above lying the same way as the nearside drawing, with depths as numbers and the axle number on each axle; the damage key on the Damage heading line; the date in the footer.

- **Still with the supplier.** From the business: a check in of a trailer the stock sheet has with the supplier is its delivery, so it is said as good news, in green on the match card and at the top of the check: "Taking delivery from the supplier", "The stock sheet has this trailer with the supplier. This check in records it arriving with us." The office sees it as a delivery. A check out of one warns, and never blocks, because the stock sheet is typed by hand and can be behind: "Stock sheet says this trailer hasn't been delivered yet", "It's still with the supplier on the stock sheet. Check it's here and this is the correct trailer. Carry on and the office will update the stock sheet." That warning stands in for the confirm-the-trailer question, so it is not asked twice. Another of our yards keeps the wrong-site warning.

- **App icon.** From the business: the STC logo always sits on dark, so it is on the app's navy. Other STC apps use the plain logo, so this one carries CHECKS under it in white Panton ExtraBold. Standard 192 and 512 icons, a maskable 512 with both inside Android's round safe zone, a 180 iPhone home screen icon and a 64 browser icon; the 32 browser tab icon is the logo alone, as a word cannot be read that small.

- **Head office to do.** From the business: when a check raises something the office has to act on (the stock sheet location to update after a delivery from the supplier or a check in from another yard, a trailer to add to the stock sheet, an STC number to give, a check out of a trailer not on a sales order, an MOT to arrange, a possibly missed check), it is listed in the email under "Head office to do" and in its own file in the zip, {base}_Head-office-to-do.txt. Not on the check sheet PDF. No list and no file when there is nothing to do. Rows with nothing in them are left out of the email.

- **Damage from the checklist, taps and drags.** From the business: answering Damaged on an item that is always in the same place puts the mark there (ITEM_PLACES in src/lib/check.ts), asking "{Item}: which side?" or "{Item}: which one?" first where it could be either, with "I'll tap where it is" to skip. Plates, lights and markers along the side, and anything inside, are left to a tap. A tap on the drawing always adds a mark; a mark moves by dragging, which starts the moment a finger moves on it (holding still for 300ms also works). The rear view names its left and right wheels (migration 010).

- **A cancelled sign in never empties the phone.** The app keeps each refreshed sign in token, locked or not, and reuses the one it already holds on unlock, because handing Supabase an old token makes it cancel the whole sign in. Before pulling it checks the sign in is live; with no sign in the server answers with nothing, and that is never taken as an empty stock sheet, no history or a deleted check. If the sign in has gone, Home says "Sign in again to carry on" and a code to the person's own email puts them back in with the PIN they already have.
- **Started time.** Unfinished checks say "started 09:41" on the day and "started 24 Nov" after it.

- **Both sheets feed the app.** The stock sheet gives every trailer we have owned, sold or ordered; Fleet Serve gives which rental trailers are on hire, to whom, and the salesman from General Update. Fleet Serve's main tab is read whether it is called Fleetserv or Fleetserve (migration 011). A push that reads no trailers is refused, so a renamed tab or column can never empty the app's list. The push has a minute to run, because the stock sheet is over 2000 rows (migration 012).

- **Trial sign in: one company code.** From the business, until SSO: everyone types the same 6 digit code, then their name, every time the app opens. The code is the password of one shared account (STC Yard (shared), role Yard staff), so it is checked by Supabase and is not in the app. Each phone gets its own sign in to that account, so two people working at once do not share a session, and each phone keeps to its own unfinished checks so nobody can carry on or delete someone else's. The typed name goes on the check as who did it (the PDF, the email, "last checked by"). The app stays open for 60 minutes unused, then asks for the code and name again. With signal the code is checked by the office every time, so changing it takes effect on every phone at once; with no signal (or too little to reach the office) the phone checks it against the code it last signed in with. Email sign in is still there for office staff: add ?email to the address once on that device (?shared puts it back). See src/lib/shared.ts.
- **Depot is picked on each check.** From the business: people travel and help at other yards, so the depot is chosen on the check in or check out screen, Carrington first, then Dukinfield, Bredbury, Hyde, Haydock, Atherton, Birkenhead, and Other to type a place. The list is the sites the office keeps in Lists, Sites (migration 013), in that order, with any new ones after. It is not tied to the person.
- **Downloading the check.** Until checks email themselves to the office, the finished screen says "Check complete" and leads with Download the check (the zip, which holds the PDF and photos). Once downloaded it says so, and the same download is on the check in History, rebuilt from the office copy if the phone has cleared it.
- **Hire details are optional.** Account no, order no, rate and replace value are labelled optional. Only the customer and the collecting reg are needed.
- **On hire, both ways.** A trailer on hire takes its customer from Fleet Serve on check in as well as check out: it is coming back from them.

- **Checking in: where it is from.** From the business: a check in starts with two buttons in one row, Returning from customer or Newly purchased. On hire picks the first, with the supplier picks the second, otherwise the person picks. Newly purchased asks for the supplier (optional, from the stock sheet's Supplier column, migration 015) instead of the customer. A Customer dropped off tick box sits left of the reg: ticked, nobody of ours collected it and no reg is needed. The collecting reg is optional both ways and has no example filled in. Hire details are not asked on a check in. The report, email and details file say the check in reason, how it arrived and the depot instead of the rate. Every later step (photos, damage against the last record, items, tyres, readings, seals and cleanliness) applies coming in as well as going out.

- **Photos never wait for the location.** The phone keeps its latest location while the camera is open and a photo takes it straight away. With none yet, it is added when it arrives, while the person looks at the photo.
- **The damage drawing keeps its size when a pin is picked.** From the business, against the pack's 60% drawing in landscape: the side list stays and the drawing does not move.
- **Straps can be typed** as well as counted with plus and minus. **Axles are 1 to 4**, from the business; tyres, photos and the PDF plan follow the number.
- **Plain file names.** From the business: the zip is "STC 145139 - check in.zip" ("(version 2)" after a reopen), with the report, details and head office to do named the same way, and folders Photos, Damage, and Tyres and readings. Photos are named for what they show ("Nearside tyre, axle 2", "Damage 1, Nearside, middle, close-up"). A photo keeps its capture name on the server, where it is the storage path.

- **Two signatures.** From the business: the person doing the check signs, then the customer (the supplier for a newly purchased trailer) types the name of the person signing and signs. Whoever hands it over or collects it may be a driver for someone else, so the name is typed every time, never filled in. Send waits for both, unless Nobody here to sign is ticked (a trailer left in the yard, say), which the report, email and details file then say in place of a name. The report labels ours STC signature and adds a Customer signature row (Signed by, For, Signed) in the space under ours, so the rest of the page does not move; the email and details file name who signed for them.

- **Trailer sales or rental.** From the business: after Check in or Check out the person picks Trailer sales or Rental. Under each: check in, "Newly-purchased stock" and "Returning from our customer"; check out, "Sold and heading to the customer" and "Going on rent to the customer". Checking in, sales means stock we bought (the supplier from the stock sheet) and rental means back from our customer. Checking out, sales takes the customer from the stock sheet and rental from Fleet Serve. It is not asked again on the first step (only a check started before the choice existed asks it there); a wrong pick is put right by going back. A sale going out asks for account and order numbers only; rate and replace value are for rental.
- **A sale is toned down.** Four photos (Front, Nearside, Offside, Rear). Damage (yes or no, and a close-up of every mark) and the signatures are needed; the general checks, tyres, readings and seals are filled in where they can be and never stop a send.
- **Photos never stop a send.** From the business, everywhere: so nobody is stuck where a photo can't be taken. The count ("4 of 7 taken") still shows and the step still leads to the next photo; nothing tells staff they are optional. A step whose only gaps are of this kind counts as done once it has been opened. The photos step offers the next step alongside the next photo.
- **Damage photos.** Every damage mark needs its close-up. The wide shot is optional.
- **Rental photos** (checklist version 3, migration 016): Front, Nearside, Rear, Offside, Floor, VTG plate and Interior (Floor and Interior only on trailers that have them). **No tyre photos**: tyre damage is marked as damage and needs its close-up.
- **Release note.** From the business: a sale going out is signed twice by the customer. The check out sheet signature is about the trailer's condition. The release note signature closes the sale and takes receipt of the trailer as theirs. The report gets a second page, the release note, with the four photos, who it went to, the released by name and that second signature. The file is "... check out report and release note.pdf".
- **Camera zoom and flash.** From the business: zoom stops under the picture (0.5x where there is an ultra-wide lens, 1x, 2x, and 3x and 5x where the phone zooms that far) and pinch to zoom. The phone's own zoom is used where it gives one, which moves between its main and telephoto lenses as the phone's camera app does; otherwise the middle of the picture is used. Below 1x the app opens the ultra-wide lens: named Ultra Wide on an iPhone, and on Android the other back camera the phone lists. If that lens won't open, 0.5x is no longer offered. The flash button uses the torch where the phone allows it, or fires the flash on the photo; it is greyed out, saying why, where the phone allows neither.

- **Collecting or delivering vehicle.** From the business, both ways: its own row, with two tick boxes side by side, Customer (Supplier for newly-purchased stock) and STC, and the reg plate under them. Only one can be ticked; the plate stays locked until one is, then takes the reg of whichever vehicle it is, theirs or ours. Optional. Replaces the Customer dropped off tick box. The report, email and details file say whose vehicle and the reg ("Customer, AB12 CDE", "STC, YX70 ABC"); older checks read as before.

- **Checking in newly-purchased stock.** From the business: it is a new record and has no STC number yet. Check in, Trailer sales asks for the chassis number (needed) and the C number, not an STC number. Either finds the trailer if the stock sheet already has it; otherwise "Carry on: new trailer" picks the trailer type and starts it with no STC number. The phone, the check in sheet (a highlighted line under the details), the email (the asset line and Head office to do) and the details file all say an STC number is needed.
- **Photos later.** From the business: checking in newly-purchased stock, the photos screen has "Take them later". The check in sheet, the email (a Photos line and Head office to do) and the details file then say the photos weren't taken at check in and are still needed, naming them. Any taken before it is sent are left off that list; if all are taken, nothing is said.

- **Other photos.** From the business: under the photos asked for, "Add a photo" asks what is in it, then opens the camera. As many as wanted. They don't count towards "x of y taken", and are named by what was typed in the zip ("Spare wheel.jpg") and in the office.

## Numbers chosen because the pack gives none

- Blur check: Laplacian variance under 25 on the 400px copy. Dark: mean brightness under 40 of 255. Near copy: 8% of a 64 bit difference hash.
- Pinch zoom on the upright damage view stops at 4x.
- A photo that will not fit under 150KB even at 1280px and quality 55 is shrunk further rather than refused.

## The report fits one page (from the business, 10 Dec 2026)

- General checks are in three columns, not two.
- When the customer or supplier signs too (or "Nobody here to sign" is ticked), both signatures share one row, half each. Beside each box: who signed and when, and for ours the role and site. The customer's name is already in the details above, so the "For" cell is dropped there. A check with only our signature keeps the full-width row. The release note page is unchanged.
- A trailer with no STC number shows just "C number / chassis" in the Asset cell. The notice under the details says the STC number is needed.
- The "Photos in zip" column says "Close-up" and "Wide shot", the same words as the file names in the zip, instead of codes like D01_1.
- An empty folder is left out of the zip, so a check with no tyre or reading photos has no "Tyres and readings" folder.

## Test records (from the business, 10 Dec 2026)

- In History, holding a check down (or right clicking it) opens a sheet with "Mark as test record" or "Not a test record". A test record shows a "TEST RECORD" badge next to Check in or Check out.
- It shows nowhere else: not on the check sheet, the email, the details file or the office area. It is only there so the test records can be removed before go live and the live ones kept.
- The flag is the `is_test` column on `checks` (migration 017), set only through `set_check_test`, which changes nothing else, so a sent check stays as it was sent. It needs signal.
- Lifting the finger after a hold would tap the sheet's backdrop and close it, so that one tap is ignored.

## Photos from the gallery are allowed (from the business, 10 Dec 2026)

- "Allow photos from the gallery" is on: checklist version 4 (migration 018), the same as version 3 apart from this. The default for a new setup is on too.
- A gallery photo is still recorded as one (`fromGallery` on the photo). It can be switched off again in the office, under Lists and wording.

## Bought back trailers (from the business, 11 Dec 2026)

- Checking in newly-purchased stock (Check in, Trailer sales), a chassis or C number that finds a trailer on the stock sheet's Sold List asks first: "We've sold this trailer before". It says who it was sold to and when, and the STC number we had it under, then asks "Are we keeping STC X, or giving it a new STC number?"
- Keep: the check carries the old STC number.
- New: the next screen asks "Do you know the new STC number?". A typed number (5 to 7 digits, not the old one) is used. "I don't know it" carries on with no STC number, as any newly-purchased trailer does.
- The check sheet's notice, the email ("Bought back" row), the details file and the head office to-do all say what the previous STC number was and whether it's kept, replaced (and by what) or still needed.
- "When" is the Sold List's Dispatch Date, or its Order Date if it hasn't one: the import now reads both (migration 019, `trailers.sold_date`).
- The supplier is filled in as the customer it was sold to, since that's most likely who it's bought back from. It can be changed.
- The sheet's sales rep and yard for a sold trailer are from when we last had it, so the "not your trailer" and "stock sheet says" questions aren't asked for a bought-back trailer.
- Only Check in, Trailer sales asks. Once the office has moved a trailer back into stock on the sheet, it's no longer on the Sold List and nothing is asked.

## Checks reach the office through Teams, not email from the phone

From the business: staff can't have their STC email on a personal phone. A sent check is no longer emailed from the phone. When a check becomes sent, the database calls `/api/notify-teams` (key in Vault as `notify_key`, matched against Vercel's `NOTIFY_KEY`), which posts a card into the Teams chat whose workflow link is in `TEAMS_WEBHOOK_URL`. The card's "Open and download" button opens the check in History, where the office downloads the zip. Anything that didn't get through is tried again every five minutes, up to five times (`teams_retry`, pg_cron). Until the link is set, nothing is posted.

History records the first download of each sent check (`mark_check_downloaded`) and has a "To download" filter, so the office can see what is still to collect. Checks sent before this went in are marked as emailed from the phone.

## The Teams card downloads the check without signing in

From the business: the office opens the card on a PC that isn't signed in to the app, so typing the code and a name each time was too slow. Each check has a random `pack_token` (migration 021). The card's "Download the check" goes to `/pack/:id?t=<token>`, which needs no sign-in: the `pack` edge function checks the token and hands over that one sent check, its checklist version and ten-minute links to its photos, and records the download as "Downloaded from Teams". The page builds the zip and the check sheet in the browser, as the phone does, and downloads both. "Open in the app" still opens it in History. Anyone holding a card's link can download that one check, so the link lives only in the Teams chat; changing a check's `pack_token` stops its old link working.

## The phone's final screen says the check has gone to the office

From the business (email to staff, 16 Dec): the yard just finishes the check and reaches the green screen. It says "Sent to the office: the office has been told in Teams". Done is the main button; Download the check and Email or share it are still there for when they're needed. A download from that screen doesn't count as the office having the check.

If nobody has downloaded a sent check a day after it was sent, it is posted to the Teams group again with an "Important: not downloaded yet" banner (migration 022, `teams_remind`, hourly at 17 minutes past). Each check is reminded once; test records are skipped.

## Back to email (18 Dec)

From the business: the Teams group didn't work for the office, so checks go to the office by email again. The Teams post on sending is switched off (trigger `checks_teams` disabled) and so are the retry and reminder jobs (`teams-retry`, `teams-remind` unscheduled). The phone's final screen leads with Download the check and Email or share it again. The Teams code, the download link and History's To download list stay in place, unused by the yard, so they can be switched back on.

## Sign now, do the full check later (18 Dec)

From the business, for busy spells: after the trailer is picked, the app asks "Full check now" or "Sign now, do the full check later". The second takes the customer step and the signatures only (`signLater: 'signing'`). Saving them does not send the check: it shows a green "Signatures saved" screen with the signatures-only check sheet to download or email, and the check waits in Unfinished as "Signatures taken, checks not complete" (`signLater: 'waiting'`, the employee's first signature kept in `dropOff`). Every part of that sheet except the details and the signatures says "Not carried out yet". Anyone then opens it from Unfinished and does the check as normal; at the end only the employee signs, with the wording from the business, and that signature replaces the first one. The customer's signature from the drop-off stays. The completed sheet notes when the signatures were taken and who did the full check.

It is offered only while the hidden `signLater` setting is on (`{"on": true, "until": ...}` in `settings`). It is not in the office area: it is switched on and off on request.

Unfinished is shared: everyone who does checks sees everyone's unfinished checks, from any phone, and can carry one on and send it (migration 024). Whoever finishes and signs a check is who checked it.
