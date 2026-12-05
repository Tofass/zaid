// Hotels and apartments inside the Alanya ilçe (Antalya). Run by scripts/osm/fetch-alanya.sh.
[out:json][timeout:180];
area["boundary"="administrative"]["admin_level"="4"]["name"="Antalya"]->.prov;
rel(area.prov)["boundary"="administrative"]["admin_level"="6"]["name"="Alanya"];
map_to_area->.ilce;
nwr(area.ilce)["tourism"~"^(hotel|apartment)$"];
out center tags;
