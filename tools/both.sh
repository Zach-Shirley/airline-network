#!/bin/sh
# styles split over two processes: sh tools/both.sh [seeds] [minutes] [first half] [second half]
node tools/sim.mjs ${1:-2} ${2:-45} ${3:-person,hub,careful,novice} > shots/a.txt & node tools/sim.mjs ${1:-2} ${2:-45} ${4:-slow,direct,managers,expander} > shots/b.txt & wait; cat shots/a.txt shots/b.txt
