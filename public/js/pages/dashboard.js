const toggleBtn = document.getElementById("theme-toggle");

toggleBtn.addEventListener("click", () => {
    document.body.classList.toggle("light-mode");

    if(document.body.classList.contains("light-mode")){
        localStorage.setItem("theme", "light");
        toggleBtn.innerText = "🌙";
    } else {
        localStorage.setItem("theme", "dark");
        toggleBtn.innerText = "☀️";
    }
});

window.onload = () => {
    const savedTheme = localStorage.getItem("theme");

    if(savedTheme === "light"){
        document.body.classList.add("light-mode");
        toggleBtn.innerText = "🌙";
    } else {
        toggleBtn.innerText = "☀️";
    }
}
