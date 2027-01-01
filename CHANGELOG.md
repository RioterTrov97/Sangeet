# sangeet

## 0.5.0

### Minor Changes

- 8864898: Finds more music videos, also when the title is in Devanagari or spelled another way, and search no longer comes back empty when YouTube corrects your spelling. A video more than a minute longer or shorter than the song is offered in the Video tab instead of playing by itself. Songs that had no video are checked again once.

## 0.4.0

### Minor Changes

- f78d3ff: Sangeet now works in CarPlay: Home, Search, Library and Downloads on the car screen, with the song that is playing. The Search tab (iOS 27 or later) opens a keyboard to find songs and lists your recent searches. Home has the same sections as on the phone, with your mixes, and each heading opens the rest. Library holds your own music. The bar with the current song is hidden while nothing is loaded. Downloads also shows the songs that were saved automatically, and Shuffle all plays everything saved on the phone. Playlists, albums, artists and mixes have a top in the colours of their cover, and the small icons take the colour of the song that is playing. Every screen uses the same cards, rows, square covers and icon tiles. The tabs are icons, and the text is readable in the car's light and dark look.
  On iOS 27 or later, Siri can also search Sangeet for songs.
- 61667e4: Discover and the mood buttons on Home now have their own look. Discover opens with large new album cards, followed by a song chart, genres, videos and ranked artists; each mood has its own colour, a Play and Shuffle card, and its own mix of songs, playlists and artists.
- 6fc15a0: On iPhone, Sangeet has two widgets. Resume continues your last song from the Home Screen, StandBy or CarPlay. Quick start adds Shuffle Liked and your recent songs.
- 6fc15a0: Lyrics now count down the parts without singing: at the start of a song, in breaks and at the end, three dots fill up next to the seconds left. This works on the phone and on the TV.
  CarPlay has a lyrics button on the playing screen. It opens the lyrics, which follow the song; tap a line to jump to it.
- 6fc15a0: Songs without lyrics now say so. On the phone the lyrics button is crossed out with "No lyrics" below it, and the player goes back to the cover; your lyrics return with the next song that has them. If the lyrics could not be checked, for example while offline, the button says "Retry lyrics".
  In CarPlay the lyrics button is dimmed and crossed out, and on the TV the layouts with lyrics are dimmed with the reason below them.
- 61667e4: Downloads is organised: switch between playlists, albums, single songs and songs saved automatically, and search in all of them. Tap a downloaded playlist or album to see just its songs on this device. Removing one keeps the songs another download still needs.
- 6fc15a0: Settings is now a short list with your account on top and a page for each topic: playback quality, downloads and storage, lyrics, Your Mixes, appearance, language, and help. Every setting is still there, and Downloads and storage shows what is using space.
- 61667e4: Choose how many songs are saved ahead of the one playing, from 1 to 10 (5 to start with), in Settings under Downloads. On mobile data only the next song is saved unless you allow more.
- 6fc15a0: On iPhone, Sangeet is now in the Shortcuts app: Resume Sangeet, Play Song and Shuffle Liked Songs. They start music without opening the app, so an automation can play a song when CarPlay connects.
- 61667e4: Home has a new, roomier layout: larger covers and text, songs first, and mood buttons (Chill, Workout, Party, Focus and more) next to For you and Discover. New sections are Jump back in, Pinned, Made for you and, on mobile data, Ready offline; without an account you can pick artists you like to fill Home with their music.
- 6fc15a0: Every song now has both a Song and a Video tab. When a song has no music video, the Video tab suggests a few that might fit, such as a live version, a cover or a lyric video, and plays the one you tap. On Android, the top row of the player no longer sits under the status bar.
- 61667e4: New: Your Mixes, in Library. See your most played songs and artists of the week, month or year with play counts, play a mix that fits the minutes you have, and find forgotten favourites, liked songs you have not played lately, music for this time of day and songs you keep skipping. Keep a mix offline or save it as a playlist. The counts stay on your phone; change or clear them in Settings.

### Patch Changes

- 6fc15a0: An artist has the same picture in your Library as on their page, and the page no longer shows one picture and then changes to another.
- 61667e4: Audio quality, on the TV and the phone, now lists only choices that sound different: Best and Data saver, plus Standard when your account gets better than the usual quality. A low-quality stand-in used when YouTube refuses a song is no longer kept for later plays.
- 61667e4: Downloads has a Play button at the top that plays everything shown as one list, with a small shuffle next to it instead of the big Shuffle all row. In the player, the lyrics, shuffle, repeat and output icons are bigger and bolder.
- 61667e4: Library no longer shows Liked Songs, Downloads or On this iPhone while they are empty. The same goes for the Library in CarPlay.
- 61667e4: A liked song now goes to Liked Songs. Every song row has a heart you can tap, the heart on a one-song album or single likes the song, and saving an album to your library has its own plus button. Liked Songs also keeps the order of your YouTube Music account, and a like your account refuses tells you so.
- 6fc15a0: Tapping a card answers at once: it gives way under your finger, a song or mix opens the full player right away and loads there (its play button too), and albums, playlists and artists open with their cover and name while the rest loads. Quick double taps no longer open the same thing twice.
- 6fc15a0: Every screen now has the same header, filter buttons and section titles: titles are the same size with a round back button, filters stay in reach under the title as you scroll, and the spacing between sections is even.
- 6fc15a0: Skipping several songs quickly no longer jumps back to one you already skipped.
- 6fc15a0: Share in the menu of a song, album, playlist or artist opens the share sheet again. On Search, recent searches no longer cover the first suggestion.
- 2d6060c: Tapping play on the mini player or the full player right after opening the app now shows the loading spinner at once.
- 6fc15a0: The Video tab is back for songs you tap in Search, on Home or on an artist page, and it no longer stays hidden after a weak connection. Liking a song now sends the like to YouTube Music in the form it accepts, and your YouTube Music library syncs even when one part of it cannot be read. While CarPlay is connected, the player says "CarPlay" where Song and Video normally are.
- 61667e4: Songs play to the end again. YouTube now cuts the plain audio file off after about a minute on some networks; Sangeet notices this and loads the song in short pieces instead, on iPhone, Android and TV. Saved songs, downloads and videos use the same way.

## 0.3.1

### Patch Changes

- 183d5ab: Your Supermix, mix cards and the play button on library playlists now show a spinner while they load, so a slow tap no longer looks like nothing happened.

## 0.3.0

### Minor Changes

- 8ec2c4b: When signed in, the avatar button and the account menu now show your YouTube Music photo and name, and Settings shows them too.
- 8ec2c4b: When signed in, History and Home's Recently played now include what you played on your other devices; History has "All devices" and "This phone" chips.
- 8ec2c4b: New "Your Recap" screen (account menu, when signed in) with a Play your Recap button and your YouTube Music Recap shelves.
- 8ec2c4b: When signed in, songs you play are now added to your YouTube history by default, so YouTube Music learns your taste for Quick picks and mixes. You can turn this off in Settings.
- 8ec2c4b: When signed in, For you now shows your own YouTube Music picks: up to 20 Quick picks, your mixes, Listen again and more, plus a Your Supermix button and your playlists and liked songs.
- 8ec2c4b: When signed in, "Add to playlist" now lists your YouTube Music playlists and can create a new one on YouTube Music or on this phone.

### Patch Changes

- 8ec2c4b: "New from artists you follow" covers up to 16 artists when signed in (your YouTube subscriptions included), and Recently played shows on a fresh signed-in phone.
- 8ec2c4b: Signing in to YouTube Music now actually works on iPhone: your Home, likes, history and photo load from your account. If you signed in before, sign in once more when the app asks.

## 0.2.0

### Minor Changes

- 4697705: Android Auto search: say or (when parked) type a search in the car to get songs, albums and artists, or say "Hey Google, play … on Sangeet". Your recent searches show up in the car too.
- 4697705: Sangeet now runs on Android phones. The same APK as the TV shows the phone app, with media notification and lock-screen controls, Material icons, songs from this phone, links shared from YouTube, YouTube Music and Spotify, the phone as a remote for the TV, in-app updates, and Android Auto.
- 4697705: The Android app now updates itself from GitHub Releases: a pill on Home and Settings > Updates offer new versions, and with automatic updates on it installs them when nothing is playing.

## 0.1.0

### Minor Changes

- First beta: iPhone app (offline downloads, synced lyrics, video mode, library, CarPlay-ready) and the Android TV app with phone remote.
