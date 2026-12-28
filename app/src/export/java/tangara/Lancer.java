package tangara;

import javax.swing.JOptionPane;

/** Première classe lancée. Elle fonctionne même avec un vieux Java, pour expliquer ce qui manque au lieu de ne rien faire. */
public class Lancer {
  public static void main(String[] args) throws Exception {
    String version = System.getProperty("java.specification.version");
    if (version.startsWith("1.") || Integer.parseInt(version) < 11) {
      JOptionPane.showMessageDialog(null, "Ce programme a besoin de Java 11 ou plus r\u00e9cent.\nCet ordinateur a Java " + version + ".", "Java est trop ancien", JOptionPane.WARNING_MESSAGE);
      return;
    }
    Class.forName("tangara.Fenetre").getMethod("ouvrir").invoke(null);
  }
}
