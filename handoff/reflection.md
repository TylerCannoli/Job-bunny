# Reflection

> **DRAFT. Tyler: rewrite this in your own words before submitting.** Claude drafted it overnight from the work log, so it describes what happened but not what you think about it. The bracketed line near the end is yours to fill in. The body is about 250 words; aim for 200–300.

The next person is a classmate or developer who wants to run Job Bunny for their own job search and help take it from demo mode to live. They need three things: a quick way to see what it is, steps that work the first time, and an honest line between "tested" and "written but never run."

I investigated seven tools and used six. Playwright was the most useful. It drove the real app as a first-time user, so every screenshot and recording is authentic. Remotion turned those recordings into the video. FFmpeg, the MCP SDK client, headless Chrome PDF export and the diagram-design skill's rules filled the gaps. Paper Reel didn't fit because it needs macOS and doesn't use real footage.

Comparing formats: the text summary was fastest for "has it been run live?", the infographic was fastest for "which steps cost money?", and only the interactive overview answered "how do I try it?" Writing the text first made the visuals faster, because it had already settled what was true.

I reused the same screenshots in the guide, overview and video, and the same verified facts everywhere.

Hand corrections included cropping a mis-sized recording, fixing blank video clips, and re-timing a caption. The biggest find was a real bug: in dev mode, Bunny's time-away greeting always said "same day." A regression test failed before the fix and passed after.

Still unverified: the live Claude API, live job boards, and the compiled desktop app.

[Your own words: which workflow you'll keep using and why.]
