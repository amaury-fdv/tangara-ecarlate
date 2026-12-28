package tangara;

import java.awt.BorderLayout;
import java.awt.Dimension;
import java.awt.EventQueue;
import java.awt.GraphicsEnvironment;
import java.awt.Rectangle;
import java.awt.Taskbar;
import java.io.IOException;
import java.util.ArrayDeque;
import java.util.Deque;
import javax.imageio.ImageIO;
import javax.swing.BorderFactory;
import javax.swing.JFrame;
import javax.swing.JOptionPane;
import javax.swing.JScrollPane;
import javax.swing.JTextArea;
import javax.swing.WindowConstants;

/** La fenêtre du programme de l'élève : son écran, et ses messages s'il en écrit. */
public class Fenetre extends JFrame {
  private static final int MESSAGES_MAX = 500;
  private final Ecran ecran = new Ecran();
  private final JTextArea texte = new JTextArea(5, 20);
  private final JScrollPane bas = new JScrollPane(texte);
  private final Deque<String> messages = new ArrayDeque<>();
  private boolean erreurMontree;

  public static void ouvrir() {
    EventQueue.invokeLater(() -> {
      try {
        new Fenetre().demarrer();
      } catch (Exception e) {
        JOptionPane.showMessageDialog(null, "Ce fichier est abîmé. Exporte à nouveau le programme depuis Tangara.", "Tangara", JOptionPane.ERROR_MESSAGE);
      }
    });
  }

  private void demarrer() throws IOException {
    setTitle(Moteur.lire("titre.txt"));
    // Fermer arrête tout, même une boucle sans fin : le programme tourne dans un autre fil.
    setDefaultCloseOperation(WindowConstants.EXIT_ON_CLOSE);
    var icone = ImageIO.read(Fenetre.class.getResource("/icone.png"));
    setIconImage(icone);
    if (Taskbar.isTaskbarSupported() && Taskbar.getTaskbar().isSupported(Taskbar.Feature.ICON_IMAGE)) Taskbar.getTaskbar().setIconImage(icone);

    Rectangle place = GraphicsEnvironment.getLocalGraphicsEnvironment().getMaximumWindowBounds();
    double echelle = Math.min(1.5, Math.min(place.width * 0.85 / Ecran.LARGEUR, (place.height * 0.85 - 60) / Ecran.HAUTEUR));
    ecran.setPreferredSize(new Dimension((int) (Ecran.LARGEUR * echelle), (int) (Ecran.HAUTEUR * echelle)));
    texte.setEditable(false);
    texte.setMargin(new java.awt.Insets(8, 12, 8, 12));
    texte.setFont(texte.getFont().deriveFont(15f));
    bas.setBorder(BorderFactory.createEmptyBorder());
    bas.setVisible(false);
    add(ecran, BorderLayout.CENTER);
    add(bas, BorderLayout.SOUTH);
    pack();
    setMinimumSize(new Dimension(400, 320));
    setLocationRelativeTo(null);
    setVisible(true);
    ecran.demarrer(new Moteur(ecran::montrer, this::ajouter, this::expliquer));
  }

  private void ajouter(String message) {
    messages.add(message);
    if (messages.size() > MESSAGES_MAX) messages.remove();
    texte.setText(String.join("\n", messages));
    texte.setCaretPosition(texte.getDocument().getLength());
    if (bas.isVisible()) return;
    bas.setVisible(true);
    // La fenêtre s'agrandit pour les messages : l'écran garde sa taille.
    if ((getExtendedState() & MAXIMIZED_BOTH) == 0) setSize(getWidth(), getHeight() + bas.getPreferredSize().height);
    validate();
  }

  /** Une seule boîte à la fois : une erreur dans une boucle ne doit pas en ouvrir cent. */
  private void expliquer(String erreur) {
    ajouter(erreur);
    if (erreurMontree) return;
    erreurMontree = true;
    JOptionPane.showMessageDialog(this, erreur, "Il y a une erreur dans le programme", JOptionPane.WARNING_MESSAGE);
  }
}
