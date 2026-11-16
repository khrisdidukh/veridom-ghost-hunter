/**
 * Credits of the demo photos (REQ-P10.4).
 *
 * One row per Creative Commons source file in `public/demo/photos-src`, mirrored
 * from `public/demo/CREDITS.md`. The evidence report prints this list for the
 * demo project. The photos are sample data, not photos of a real site.
 */
export interface PhotoCredit {
  /** File name in public/demo/photos-src. */
  fileName: string;
  author: string;
  licence: string;
  /** Page of the file on Wikimedia Commons. */
  url: string;
}

const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;

function credit(fileName: string, author: string, licence: string): PhotoCredit {
  return { fileName, author, licence, url: commons(fileName) };
}

const UF = "Dornbirn-Ebnit-underfloor_heating-system-";

export const DEMO_CREDITS: PhotoCredit[] = [
  credit("Dampfbremse.jpg", "Ampack", "CC BY-SA 4.0"),
  credit("Dampfbremse_mit_Klebestreifen_Modellaufbau.jpg", "HTL-Mödchen23", "CC BY-SA 4.0"),
  credit(`${UF}01ASD.jpg`, "Asurnipal", "CC BY-SA 4.0"),
  credit(`${UF}02ASD.jpg`, "Asurnipal", "CC BY-SA 4.0"),
  credit(`${UF}03ASD.jpg`, "Asurnipal", "CC BY-SA 4.0"),
  credit(`${UF}04ASD.jpg`, "Asurnipal", "CC BY-SA 4.0"),
  credit(`${UF}05ASD.jpg`, "Asurnipal", "CC BY-SA 4.0"),
  credit(`${UF}06ASD.jpg`, "Asurnipal", "CC BY-SA 4.0"),
  credit(`${UF}07ASD.jpg`, "Asurnipal", "CC BY-SA 4.0"),
  credit(`${UF}08ASD.jpg`, "Asurnipal", "CC BY-SA 4.0"),
  credit("Dornbirn-liquid_screed-01ASD.jpg", "Asurnipal", "CC BY-SA 4.0"),
  credit("Dornbirn-liquid_screed-02ASD.jpg", "Asurnipal", "CC BY-SA 4.0"),
  credit("Dornbirn-liquid_screed-03ASD.jpg", "Asurnipal", "CC BY-SA 4.0"),
  credit("Einbau_Anhydritestrich.jpg", "Frank Eritt", "CC BY-SA 4.0"),
  credit(
    "Electrical-wiring-rough-in.jpg",
    "Original photo: Amy Bonilla on Flickr; modified by Gazebo on July 21, 2015",
    "CC BY-SA 2.0",
  ),
  credit("Estrichverlegung_2.jpg", "Hundehalter", "CC BY-SA 3.0"),
  credit("Mansard-window-installation-vapor-barrier-before-finishing.jpg", "WorkerDi", "CC BY-SA 4.0"),
];

export const DEMO_CREDITS_NOTE =
  "Demo photos are sample data from Wikimedia Commons under Creative Commons licences. They do not show a real site.";
