#!/bin/sh
# all styles, two processes at a time: sh tools/both.sh [seeds] [minutes]
node tools/sim.mjs ${1:-2} ${2:-45} hub,careful,novice > shots/a.txt & node tools/sim.mjs ${1:-2} ${2:-45} slow,direct,managers,expander > shots/b.txt & wait; cat shots/a.txt shots/b.txt
