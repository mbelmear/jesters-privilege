# Book covers of our own

An image here is the cover on a book's card, whatever Open Library has. Use it when a cover is missing or wrong.

1. Name the image for the link the card opens: drop `https://` (or `http://`) and `www.`, and turn every run of characters that aren't letters or digits into one hyphen, with none at the end. `https://www.amazon.com/dp/B0C9N1DB9N` is `amazon-com-dp-B0C9N1DB9N.jpg`. A long link's name is cut, so copy that one: the build's log prints it for a book without a cover, and for a wrong cover it's the end of the image's own address on the page, `/covers/<name>.webp`.
2. Save it as `.jpg`, `.png` or `.webp`, at least 336 pixels wide if you can.
3. Open a pull request. It changes what visitors see, so it waits for a Jester's approval.
