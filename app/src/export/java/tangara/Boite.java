package tangara;

import java.awt.BorderLayout;
import java.awt.Color;
import java.awt.Cursor;
import java.awt.Dialog;
import java.awt.Dimension;
import java.awt.FlowLayout;
import java.awt.Font;
import java.awt.Frame;
import java.awt.Graphics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.Window;
import java.awt.event.KeyEvent;
import javax.swing.BorderFactory;
import javax.swing.JButton;
import javax.swing.JComponent;
import javax.swing.JDialog;
import javax.swing.JPanel;
import javax.swing.JScrollPane;
import javax.swing.JTextArea;
import javax.swing.KeyStroke;
import javax.swing.ScrollPaneConstants;

/** La petite fenêtre d'une Question ou d'une Information, aux couleurs de Tangara. */
class Boite extends JDialog {
  private static final int LARGEUR = 380;
  private static final int HAUTEUR_MAX = 320;
  private int choix;

  private Boite(Window parent, String titre, String texte, String[] boutons) {
    super(parent, titre, ModalityType.APPLICATION_MODAL);
    // Fermer sans choisir compte comme le dernier bouton : « Non », ou « OK ».
    choix = boutons.length - 1;
    JPanel fond = new JPanel(new BorderLayout(0, 18));
    fond.setBackground(Color.WHITE);
    fond.setBorder(BorderFactory.createEmptyBorder(22, 24, 18, 24));

    JTextArea question = new JTextArea(texte);
    question.setLineWrap(true);
    question.setWrapStyleWord(true);
    question.setEditable(false);
    question.setFocusable(false);
    question.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 17));
    question.setForeground(new Color(0x11191d));
    question.setBackground(Color.WHITE);
    // Sa hauteur dépend de sa largeur : il faut la donner avant de la demander.
    question.setSize(LARGEUR, Short.MAX_VALUE);
    JScrollPane defile = new JScrollPane(question, ScrollPaneConstants.VERTICAL_SCROLLBAR_AS_NEEDED, ScrollPaneConstants.HORIZONTAL_SCROLLBAR_NEVER);
    defile.setBorder(BorderFactory.createEmptyBorder());
    defile.setPreferredSize(new Dimension(LARGEUR, Math.min(HAUTEUR_MAX, question.getPreferredSize().height)));
    fond.add(defile, BorderLayout.CENTER);

    JPanel bas = new JPanel(new FlowLayout(FlowLayout.RIGHT, 8, 0));
    bas.setOpaque(false);
    for (int n = 0; n < boutons.length; n++) {
      Touche bouton = new Touche(boutons[n], n == 0);
      int numero = n;
      bouton.addActionListener(e -> {
        choix = numero;
        dispose();
      });
      bas.add(bouton);
      if (n == 0) getRootPane().setDefaultButton(bouton);
    }
    fond.add(bas, BorderLayout.SOUTH);
    setContentPane(fond);
    getRootPane().registerKeyboardAction(e -> dispose(), KeyStroke.getKeyStroke(KeyEvent.VK_ESCAPE, 0), JComponent.WHEN_IN_FOCUSED_WINDOW);
    setResizable(false);
    pack();
    setLocationRelativeTo(parent);
  }

  /** Pose la question et attend. Renvoie le numéro du bouton choisi. */
  static int demander(Window parent, String texte, String[] boutons) {
    String titre = parent instanceof Frame ? ((Frame) parent).getTitle() : ((Dialog) parent).getTitle();
    Boite boite = new Boite(parent, titre, texte, boutons);
    boite.setVisible(true);
    return boite.choix;
  }

  private static class Touche extends JButton {
    private final boolean principal;

    Touche(String texte, boolean principal) {
      super(texte);
      this.principal = principal;
      setFont(new Font(Font.SANS_SERIF, Font.BOLD, 15));
      setForeground(principal ? Color.WHITE : new Color(0x11191d));
      setBorder(BorderFactory.createEmptyBorder(9, 20, 9, 20));
      setContentAreaFilled(false);
      setFocusPainted(false);
      setCursor(Cursor.getPredefinedCursor(Cursor.HAND_CURSOR));
    }

    @Override
    protected void paintComponent(Graphics g0) {
      Graphics2D g = (Graphics2D) g0.create();
      g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
      Color fond = principal ? new Color(0xbf3022) : new Color(0xe9eef0);
      g.setColor(getModel().isPressed() || getModel().isRollover() ? fond.darker() : fond);
      g.fillRoundRect(0, 0, getWidth(), getHeight(), 14, 14);
      if (isFocusOwner()) {
        // Le bouton que choisit la barre d'espace.
        g.setColor(principal ? Color.WHITE : new Color(0x1f6b8a));
        g.drawRoundRect(3, 3, getWidth() - 7, getHeight() - 7, 10, 10);
      }
      g.dispose();
      super.paintComponent(g0);
    }
  }
}
