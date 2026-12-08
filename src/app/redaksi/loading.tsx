export default function RedaksiLoading() {
  return (
    <div
      style={{
        minHeight: "100dvh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#e8edf2",
        color: "#4b5b70",
        fontSize: 13.5,
      }}
      aria-busy="true"
    >
      Memuat Ruang Redaksi...
    </div>
  );
}
