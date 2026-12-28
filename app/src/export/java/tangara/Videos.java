package tangara;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import javax.imageio.ImageIO;

/** Les vidéos du .jar. Java n'en lit aucune : Tangara en a fait des suites de photos et des sons, voir convertirVideo dans video.ts. */
class Videos {
  /** Une vidéo : ses photos, l'une derrière l'autre dans un seul fichier. */
  static class Bande {
    final String son;
    private final byte[] octets;
    private final double parSeconde;
    /** Où commence chaque photo, puis la fin de la dernière. */
    private final int[] debuts;
    private int montree = -1;
    private BufferedImage image;

    Bande(byte[] octets, double parSeconde, int[] tailles, String son) {
      this.octets = octets;
      this.parSeconde = parSeconde;
      this.son = son;
      debuts = new int[tailles.length + 1];
      for (int n = 0; n < tailles.length; n++) debuts[n + 1] = debuts[n] + tailles[n];
    }

    /** L'image à ce moment, en millièmes de seconde. Null si elle ne peut pas être lue. */
    synchronized BufferedImage image(double moment) {
      int n = Math.max(0, Math.min(debuts.length - 2, (int) (moment * parSeconde / 1000)));
      if (n == montree) return image;
      montree = n;
      try {
        image = ImageIO.read(new ByteArrayInputStream(octets, debuts[n], debuts[n + 1] - debuts[n]));
      } catch (IOException e) {
        image = null;
      }
      return image;
    }
  }

  private static final Map<String, Bande> BANDES = new ConcurrentHashMap<>();

  static void ajouter(String source, double parSeconde, int[] tailles, String son) throws IOException {
    if (BANDES.containsKey(source)) return;
    try (InputStream entree = Videos.class.getResourceAsStream("/" + source)) {
      BANDES.put(source, new Bande(entree.readAllBytes(), parSeconde, tailles, son));
    }
  }

  static Bande bande(String source) {
    return source == null ? null : BANDES.get(source);
  }
}
