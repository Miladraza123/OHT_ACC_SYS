#!/bin/bash
# OHT Print Agent chalaye (Mac / Linux). Terminal: ./start-agent.sh
cd "$(dirname "$0")"
while true; do node agent.mjs; echo "Agent ruk gaya, 5 second baad dobara..."; sleep 5; done
