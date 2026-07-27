## SAMESAME

A simple HTML and JS game about drawing identical pictures. The game works like this: 

* A random topic is drawn from a number of different wordlists
* 2 keywords are chosen from an adjective and noun list: for exampple, a spiky lion, floating cube or loud skyscraper/ 
* There are two rectangular drawing areas side by side
* the player has 1 minute to draw identical pictures in 
* The player is scored based the complexity of the drawing, multiplied by how close they are together
* Complexity is measured in the number of voids and intersections in the drawing: solid areas are easy to replicate so are not complex
* Similarity is measured by how many pixels in each image are identical at the end

The game is a basic score attack, with a local daily leaderboard 

# tech stack

Uses SolidJS for reactivity, and canvas for drawing. 

Styling is in a handdrawn style using rough texttures and a monospace font. Styling should be minimal 

# Deployment

Github pages deployment on the production branch