import java.awt.Component;
import java.awt.Container;
import java.awt.EventQueue;
import java.awt.Frame;
import java.awt.event.MouseEvent;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;
import javax.swing.JFrame;
import javax.swing.JTextArea;

/** Ouvre la vraie fenêtre du .jar, clique à un endroit de l'écran, et écrit ce qu'elle montre. Arguments : x et y depuis le coin de l'écran, une image à créer. */
public class Cliquer {
  public static void main(String[] a) throws Exception {
    Class.forName("tangara.Lancer").getMethod("main", String[].class).invoke(null, (Object) new String[0]);
    JFrame fenetre = null;
    for (int i = 0; i < 100 && fenetre == null; i++) {
      Thread.sleep(50);
      for (Frame f : Frame.getFrames()) if (f.isShowing()) fenetre = (JFrame) f;
    }
    Thread.sleep(2000);
    JFrame f = fenetre;
    Component ecran = f.getContentPane().getComponent(0);
    // Même agrandissement que Fenetre : la hauteur ou la largeur disponible, sans dépasser 1,5.
    java.awt.Rectangle place = java.awt.GraphicsEnvironment.getLocalGraphicsEnvironment().getMaximumWindowBounds();
    double k = Math.min(1.5, Math.min(place.width * 0.85 / 640, (place.height * 0.85 - 60) / 480));
    int x = (int) (Double.parseDouble(a[0]) * k), y = (int) (Double.parseDouble(a[1]) * k);
    EventQueue.invokeAndWait(() -> {
      for (int genre : new int[] {MouseEvent.MOUSE_PRESSED, MouseEvent.MOUSE_RELEASED}) ecran.dispatchEvent(new MouseEvent(ecran, genre, System.currentTimeMillis(), 0, x, y, 1, false, MouseEvent.BUTTON1));
    });
    Thread.sleep(1500);
    EventQueue.invokeAndWait(() -> {
      BufferedImage image = new BufferedImage(f.getContentPane().getWidth(), f.getContentPane().getHeight(), BufferedImage.TYPE_INT_RGB);
      f.getContentPane().paint(image.getGraphics());
      try {
        ImageIO.write(image, "png", new File(a[2]));
      } catch (java.io.IOException e) {
        throw new RuntimeException(e);
      }
      System.out.println("TITRE " + f.getTitle());
      System.out.println("TAILLE " + ecran.getWidth() + " " + ecran.getHeight());
      System.out.println("MESSAGES " + messages(f.getContentPane()).replace('\n', '|'));
    });
    System.exit(0);
  }

  private static String messages(Container c) {
    for (Component x : c.getComponents()) {
      if (x instanceof JTextArea) return ((JTextArea) x).getText();
      if (x instanceof Container) {
        String t = messages((Container) x);
        if (!t.isEmpty()) return t;
      }
    }
    return "";
  }
}
