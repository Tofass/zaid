// Administrative units and named places inside the Alanya ilçe, used to assign hotels to districts by coordinates.
[out:json][timeout:180];
area["boundary"="administrative"]["admin_level"="4"]["name"="Antalya"]->.prov;
rel(area.prov)["boundary"="administrative"]["admin_level"="6"]["name"="Alanya"]->.ilceRel;
.ilceRel map_to_area->.ilce;
(
  .ilceRel;
  rel(area.ilce)["boundary"="administrative"]["admin_level"~"^(7|8|9|10)$"];
  node(area.ilce)["place"~"^(town|village|suburb|neighbourhood|quarter|hamlet)$"];
);
out geom;
