import java.awt.Component;
import java.awt.Container;
import java.awt.EventQueue;
import java.awt.Frame;
import java.awt.Window;
import java.awt.event.KeyEvent;
import java.awt.event.MouseEvent;
import java.awt.event.MouseWheelEvent;
import java.awt.image.BufferedImage;
import java.io.File;
import javax.imageio.ImageIO;
import javax.swing.JButton;
import javax.swing.JDialog;
import javax.swing.JFrame;
import javax.swing.JTextArea;
import javax.swing.JTextField;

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
    // Ensuite, des gestes comme « touche:droite », « case:Léa » ou « reponse:Oui ».
    for (int i = 3; i < a.length; i++) {
      String[] geste = a[i].split(":", 2);
      EventQueue.invokeLater(() -> faire(ecran, geste[0], geste[1]));
      Thread.sleep(700);
    }
    EventQueue.invokeAndWait(() -> {
      BufferedImage image = new BufferedImage(f.getContentPane().getWidth(), f.getContentPane().getHeight(), BufferedImage.TYPE_INT_RGB);
      f.getContentPane().paint(image.getGraphics());
      try {
        ImageIO.write(image, "png", new File(a[2]));
      } catch (java.io.IOException e) {
        throw new RuntimeException(e);
      }
      System.out.println("TITRE " + f.getTitle());
      System.out.println("SONS " + lu("joues"));
      System.out.println("OUVERTS " + lu("ouverts"));
      System.out.println("AVANCE " + lu("avance"));
      System.out.println("TAILLE " + ecran.getWidth() + " " + ecran.getHeight());
      System.out.println("MESSAGES " + messages(f.getContentPane()).replace('\n', '|'));
    });
    System.exit(0);
  }

  private static Object lu(String nom) {
    try {
      var joues = Class.forName("tangara.Sons").getDeclaredField(nom);
      joues.setAccessible(true);
      return joues.get(null);
    } catch (ReflectiveOperationException e) {
      return e;
    }
  }

  private static void faire(Component ecran, String genre, String valeur) {
    if (genre.equals("dans")) {
      // Un geste dans une Fenêtre : « dans:titre:clic:40,30 ».
      String[] suite = valeur.split(":", 3);
      faire(volet(suite[0]).getContentPane().getComponent(0), suite[1], suite[2]);
    } else if (genre.equals("fermer")) {
      volet(valeur).dispatchEvent(new java.awt.event.WindowEvent(volet(valeur), java.awt.event.WindowEvent.WINDOW_CLOSING));
    } else if (genre.equals("fenetres")) {
      StringBuilder liste = new StringBuilder("FENETRES " + valeur);
      for (Window w : Window.getWindows()) if (w.isShowing() && w instanceof JDialog) liste.append(" ").append(((JDialog) w).getTitle()).append("=").append(((JDialog) w).getContentPane().getWidth()).append("x").append(((JDialog) w).getContentPane().getHeight());
      System.out.println(liste);
    } else if (genre.equals("debrancher")) {
      // Ce faux micro s'arrête quand on interrompt son fil.
      for (Thread t : Thread.getAllStackTraces().keySet()) if (t.getName().equals("micro")) t.interrupt();
    } else if (genre.equals("micro")) {
      // Le signe « Micro ouvert », en haut à droite.
      for (int sens : new int[] {MouseEvent.MOUSE_PRESSED, MouseEvent.MOUSE_RELEASED}) ecran.dispatchEvent(new MouseEvent(ecran, sens, System.currentTimeMillis(), 0, ecran.getWidth() - 40, 24, 1, false, MouseEvent.BUTTON1));
    } else if (genre.equals("trait") || genre.equals("clic")) {
      String[] points = valeur.split(" ");
      double k = ecran.getWidth() / 640.0;
      for (int i = 0; i <= points.length; i++) {
        String[] p = points[Math.min(i, points.length - 1)].split(",");
        int sens = i == 0 ? MouseEvent.MOUSE_PRESSED : i == points.length ? MouseEvent.MOUSE_RELEASED : MouseEvent.MOUSE_DRAGGED;
        ecran.dispatchEvent(new MouseEvent(ecran, sens, System.currentTimeMillis(), 0, (int) (Integer.parseInt(p[0]) * k), (int) (Integer.parseInt(p[1]) * k), 1, false, MouseEvent.BUTTON1));
      }
    } else if (genre.equals("molette")) {
      // « x,y,crans », vers le bas si le nombre est positif.
      String[] p = valeur.split(",");
      double k = ecran.getWidth() / 640.0;
      ecran.dispatchEvent(new MouseWheelEvent(ecran, MouseEvent.MOUSE_WHEEL, System.currentTimeMillis(), 0, (int) (Integer.parseInt(p[0]) * k), (int) (Integer.parseInt(p[1]) * k), 0, false, MouseWheelEvent.WHEEL_UNIT_SCROLL, 1, Integer.parseInt(p[2])));
    } else if (genre.equals("touche")) {
      int code = valeur.equals("droite") ? KeyEvent.VK_RIGHT : KeyEvent.getExtendedKeyCodeForChar(valeur.charAt(0));
      char lettre = valeur.length() > 1 ? KeyEvent.CHAR_UNDEFINED : valeur.charAt(0);
      for (int sens : new int[] {KeyEvent.KEY_PRESSED, KeyEvent.KEY_RELEASED}) ecran.dispatchEvent(new KeyEvent(ecran, sens, System.currentTimeMillis(), 0, code, lettre));
    } else if (genre.equals("photo")) {
      // La petite fenêtre ouverte.
      for (Window w : Window.getWindows()) {
        if (!w.isShowing() || !(w instanceof JDialog)) continue;
        Container dedans = ((JDialog) w).getContentPane();
        BufferedImage image = new BufferedImage(dedans.getWidth(), dedans.getHeight(), BufferedImage.TYPE_INT_RGB);
        dedans.paint(image.getGraphics());
        try {
          ImageIO.write(image, "png", new File(valeur));
        } catch (java.io.IOException e) {
          throw new RuntimeException(e);
        }
      }
    } else if (genre.equals("couleur")) {
      trouver((Container) ecran, javax.swing.JComboBox.class, null).setSelectedItem(valeur);
    } else if (genre.equals("case")) {
      JTextField champ = trouver((Container) ecran, JTextField.class, null);
      champ.setText(valeur);
      champ.postActionEvent();
    } else {
      for (Window w : Window.getWindows()) {
        JButton bouton = w.isShowing() && w instanceof JDialog ? trouver(w, JButton.class, valeur) : null;
        if (bouton != null) bouton.doClick();
      }
    }
  }

  private static JDialog volet(String titre) {
    for (Window w : Window.getWindows()) if (w.isShowing() && w instanceof JDialog && ((JDialog) w).getTitle().equals(titre)) return (JDialog) w;
    throw new IllegalStateException("Pas de fenêtre " + titre);
  }

  private static <T extends Component> T trouver(Container c, Class<T> genre, String texte) {
    for (Component x : c.getComponents()) {
      if (genre.isInstance(x) && (texte == null || texte.equals(((JButton) x).getText()))) return genre.cast(x);
      T dedans = x instanceof Container ? trouver((Container) x, genre, texte) : null;
      if (dedans != null) return dedans;
    }
    return null;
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
